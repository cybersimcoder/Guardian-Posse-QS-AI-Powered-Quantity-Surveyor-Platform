/**
 * CLAM — CNN-LSTM-AM (Attention Mechanism)
 * Lighter architecture than DCA-BiLSTM:
 *   Input [T, 1]
 *   → Conv1D (k=5, filters=32, relu)      — single-scale feature extraction
 *   → LSTM (units=32, returnSeqs=True)    — unidirectional temporal context
 *   → Attention: Dense(1,tanh)→Softmax    — highlights key time steps
 *   → Weighted GlobalAvgPool → [32]
 *   → Dense(16, relu) → Dense(T)          — reconstruction
 *   Loss: MSE (autoencoder)
 *
 * Works from as few as 5 readings — useful early in the survey campaign
 * before DCA-BiLSTM has enough data.
 */

import * as tf from "@tensorflow/tfjs";
import type { TrainingProgress, AnomalyResult } from "./dcaBiLSTM";

const CLAM_MIN_SEQ = 5;

export class CLAMDetector {
  private model: tf.LayersModel | null = null;
  private seqLen: number;
  private mean = 0;
  private std = 1;
  public trained = false;

  constructor(seqLen: number) {
    this.seqLen = Math.max(seqLen, CLAM_MIN_SEQ);
  }

  static get minReadings(): number { return CLAM_MIN_SEQ; }

  // ─── Build ──────────────────────────────────────────────────────────────────

  private build(): tf.LayersModel {
    const T = this.seqLen;
    const input = tf.input({ shape: [T, 1], name: "clam_input" });

    // Single CNN path (k=5)
    const cnn = tf.layers
      .conv1d({ filters: 32, kernelSize: 5, padding: "same", activation: "relu", name: "clam_cnn" })
      .apply(input) as tf.SymbolicTensor;

    // Unidirectional LSTM
    const lstmOut = tf.layers
      .lstm({ units: 32, returnSequences: true, name: "clam_lstm" })
      .apply(cnn) as tf.SymbolicTensor;

    // Attention mechanism
    const attScores = tf.layers
      .dense({ units: 1, activation: "tanh", name: "clam_att_score" })
      .apply(lstmOut) as tf.SymbolicTensor;

    const attWeights = tf.layers
      .softmax({ axis: 1, name: "clam_att_weights" })
      .apply(attScores) as tf.SymbolicTensor;

    const weighted = tf.layers
      .multiply({ name: "clam_att_apply" })
      .apply([lstmOut, attWeights]) as tf.SymbolicTensor;

    const context = tf.layers
      .globalAveragePooling1d({ name: "clam_context" })
      .apply(weighted) as tf.SymbolicTensor;

    const bottleneck = tf.layers
      .dense({ units: 16, activation: "relu", name: "clam_bottleneck" })
      .apply(context) as tf.SymbolicTensor;

    const reconstruction = tf.layers
      .dense({ units: T, activation: "linear", name: "clam_recon" })
      .apply(bottleneck) as tf.SymbolicTensor;

    const model = tf.model({
      inputs: input,
      outputs: [reconstruction, attWeights],
      name: "clam_autoencoder",
    });

    (model.compile as (args: any) => void)({
      optimizer: tf.train.adam(0.008),
      loss: ["meanSquaredError", null],
      lossWeights: [1, 0],
    });

    return model;
  }

  // ─── Normalise ──────────────────────────────────────────────────────────────

  private normalise(values: number[]): number[] {
    this.mean = values.reduce((a, b) => a + b, 0) / values.length;
    const variance = values.reduce((a, b) => a + (b - this.mean) ** 2, 0) / values.length;
    this.std = Math.sqrt(variance) || 1;
    return values.map(v => (v - this.mean) / this.std);
  }

  private denormalise(values: number[]): number[] {
    return values.map(v => v * this.std + this.mean);
  }

  // ─── Train ──────────────────────────────────────────────────────────────────

  async train(
    rawValues: number[],
    epochs = 30,
    onProgress?: (p: TrainingProgress) => void,
  ): Promise<void> {
    if (rawValues.length < CLAM_MIN_SEQ) return;

    const normed = this.normalise(rawValues);
    const T = this.seqLen;

    const sequences: number[][] = [];
    for (let i = 0; i <= normed.length - T; i++) {
      sequences.push(normed.slice(i, i + T));
    }

    // If we can't make a window, pad the only sequence
    if (!sequences.length) {
      const padded = [...normed, ...new Array(T - normed.length).fill(0)];
      sequences.push(padded.slice(0, T));
    }

    const xs = tf.tensor3d(
      sequences.map(s => s.map(v => [v])),
      [sequences.length, T, 1],
    );
    const ys = tf.tensor2d(sequences, [sequences.length, T]);
    const attDummy = tf.zeros([sequences.length, T, 1]);

    if (!this.model) this.model = this.build();

    await this.model.fit(xs, [ys, attDummy], {
      epochs,
      batchSize: Math.min(4, sequences.length),
      shuffle: true,
      verbose: 0,
      callbacks: {
        onEpochEnd: (epoch, logs) => {
          onProgress?.({ epoch: epoch + 1, totalEpochs: epochs, loss: logs?.loss ?? 0 });
        },
      },
    });

    xs.dispose(); ys.dispose(); attDummy.dispose();
    this.trained = true;
  }

  // ─── Analyse ────────────────────────────────────────────────────────────────

  async analyse(rawValues: number[]): Promise<AnomalyResult | null> {
    if (!this.model || !this.trained) return null;
    const T = this.seqLen;
    const slice = rawValues.slice(-T);
    if (slice.length < T) return null;

    const normed = slice.map(v => (v - this.mean) / this.std);
    const input = tf.tensor3d([normed.map(v => [v])], [1, T, 1]);
    const [reconT, attT] = this.model.predict(input) as tf.Tensor[];

    const reconNormed = Array.from(await reconT.data());
    const attRaw = Array.from(await attT.data()).slice(0, T);

    input.dispose(); reconT.dispose(); attT.dispose();

    const reconstructed = this.denormalise(reconNormed);
    const errors = slice.map((v, i) => Math.abs(v - (reconstructed[i] ?? v)));
    const maxErr = Math.max(...errors) || 1;
    const scores = errors.map(e => e / maxErr);

    const attMax = Math.max(...attRaw) || 1;
    const attentionWeights = attRaw.map(w => w / attMax);

    // Trend
    const window = slice.slice(-5);
    const n = window.length;
    const xMean = (n - 1) / 2;
    const yMean = window.reduce((a, b) => a + b, 0) / n;
    const slope = window.reduce((acc, y, i) => acc + (i - xMean) * (y - yMean), 0) /
      (window.reduce((acc, _, i) => acc + (i - xMean) ** 2, 0) || 1);
    const slopeNorm = slope / (yMean || 1);
    const trendDirection: AnomalyResult["trendDirection"] =
      slopeNorm > 0.02 ? "rising" : slopeNorm < -0.02 ? "falling" : "stable";
    const trendConfidence = Math.min(Math.abs(slopeNorm) * 10, 1);
    const predictedNext = (reconstructed[T - 1] ?? slice[slice.length - 1]!) + slope;

    const overallAnomalyScore = Math.min(
      0.7 * (errors.reduce((a, b) => a + b, 0) / errors.length / maxErr) + 0.3 * Math.max(...scores),
      1,
    );

    return { scores, attentionWeights, trendDirection, trendConfidence, overallAnomalyScore, predictedNext, reconstructed };
  }

  dispose(): void {
    this.model?.dispose();
    this.model = null;
    this.trained = false;
  }
}
