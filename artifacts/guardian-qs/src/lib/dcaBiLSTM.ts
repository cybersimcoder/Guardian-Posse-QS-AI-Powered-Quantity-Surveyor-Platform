/**
 * DCA-BiLSTM: Dual-path Convolutional Neural Network with Attention + Bidirectional LSTM
 * Applied to radiation survey time-series anomaly detection.
 *
 * Architecture:
 *  Input [T, 1]
 *    ├─ Conv1D (kernel=3)  ← short-scale features (local spikes)
 *    └─ Conv1D (kernel=7)  ← long-scale features (contamination gradients)
 *    └─ Concatenate [T, 64]
 *    └─ Conv1D (kernel=1)  ← cross-scale projection [T, 32]
 *    └─ Bidirectional LSTM (units=16, returnSeqs=True) [T, 32]
 *    └─ Attention: Dense(1, tanh) → Softmax → Weighted BiLSTM → [T, 32]
 *    └─ GlobalAvgPool → [32] context vector
 *    └─ Dense(seqLen)  ← reconstruction (autoencoder)
 *  Loss: MSE(input, reconstruction)
 *  Anomaly score = per-step reconstruction error (normalised 0-1)
 *  Attention weights = which time steps drove the reconstruction most
 */

import * as tf from "@tensorflow/tfjs";

export interface TrainingProgress {
  epoch: number;
  totalEpochs: number;
  loss: number;
}

export interface AnomalyResult {
  scores: number[];             // Reconstruction error per time step [0-1]
  attentionWeights: number[];   // Attention distribution over time steps [0-1]
  trendDirection: "rising" | "falling" | "stable";
  trendConfidence: number;      // 0-1
  overallAnomalyScore: number;  // 0-1 composite
  predictedNext: number;        // Predicted next raw value (de-normalised)
  reconstructed: number[];      // Reconstructed sequence (de-normalised)
}

interface ModelPair {
  autoencoder: tf.LayersModel;
  encoder: tf.LayersModel;    // sub-model that returns BiLSTM + attention weights
}

export class DCABiLSTMDetector {
  private autoencoder: tf.LayersModel | null = null;
  private seqLen: number;
  private mean = 0;
  private std = 1;
  public trained = false;

  constructor(seqLen: number = 20) {
    this.seqLen = seqLen;
  }

  // ─── Build model ────────────────────────────────────────────────────────────

  private buildAutoencoder(): tf.LayersModel {
    const seqLen = this.seqLen;
    const cnnFilters = 32;
    const lstmUnits = 16;

    const input = tf.input({ shape: [seqLen, 1], name: "measurement_sequence" });

    // ── Dual CNN paths ──────────────────────────────────────────────────────
    const shortPath = tf.layers
      .conv1d({ filters: cnnFilters, kernelSize: 3, padding: "same", activation: "relu", name: "cnn_short" })
      .apply(input) as tf.SymbolicTensor;

    const longPath = tf.layers
      .conv1d({ filters: cnnFilters, kernelSize: 7, padding: "same", activation: "relu", name: "cnn_long" })
      .apply(input) as tf.SymbolicTensor;

    // ── Merge dual paths ────────────────────────────────────────────────────
    const merged = tf.layers
      .concatenate({ name: "dual_path_concat" })
      .apply([shortPath, longPath]) as tf.SymbolicTensor;  // [T, 64]

    // ── Cross-scale projection ──────────────────────────────────────────────
    const projected = tf.layers
      .conv1d({ filters: cnnFilters, kernelSize: 1, activation: "relu", name: "cross_scale_proj" })
      .apply(merged) as tf.SymbolicTensor;  // [T, 32]

    // ── Bidirectional LSTM ──────────────────────────────────────────────────
    const bilstmOut = tf.layers
      .bidirectional({
        layer: tf.layers.lstm({ units: lstmUnits, returnSequences: true, name: "lstm_core" }),
        name: "bilstm",
      })
      .apply(projected) as tf.SymbolicTensor;  // [T, 32]

    // ── Attention mechanism ─────────────────────────────────────────────────
    const attScores = tf.layers
      .dense({ units: 1, activation: "tanh", name: "attention_score" })
      .apply(bilstmOut) as tf.SymbolicTensor;  // [T, 1]

    const attWeights = tf.layers
      .softmax({ axis: 1, name: "attention_weights" })
      .apply(attScores) as tf.SymbolicTensor;  // [T, 1]  — distribution over time steps

    // Attention-weighted BiLSTM output
    const weightedOut = tf.layers
      .multiply({ name: "attention_applied" })
      .apply([bilstmOut, attWeights]) as tf.SymbolicTensor;  // [T, 32]

    // ── Context vector ──────────────────────────────────────────────────────
    const context = tf.layers
      .globalAveragePooling1d({ name: "context_vector" })
      .apply(weightedOut) as tf.SymbolicTensor;  // [32]

    // ── Bottleneck ──────────────────────────────────────────────────────────
    const bottleneck = tf.layers
      .dense({ units: lstmUnits, activation: "relu", name: "bottleneck" })
      .apply(context) as tf.SymbolicTensor;

    // ── Reconstruction (decoder) ────────────────────────────────────────────
    const reconstruction = tf.layers
      .dense({ units: seqLen, activation: "linear", name: "reconstruction" })
      .apply(bottleneck) as tf.SymbolicTensor;

    const model = tf.model({
      inputs: input,
      outputs: [reconstruction, attWeights],
      name: "dca_bilstm_autoencoder",
    });

    (model.compile as (args: any) => void)({
      optimizer: tf.train.adam(0.005),
      loss: ["meanSquaredError", null],
      lossWeights: [1, 0],
    });

    return model;
  }

  // ─── Normalise helpers ──────────────────────────────────────────────────────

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
    epochs = 40,
    onProgress?: (p: TrainingProgress) => void,
  ): Promise<void> {
    if (rawValues.length < this.seqLen) {
      console.warn("DCA-BiLSTM: not enough data, need at least", this.seqLen, "readings");
      return;
    }

    const normed = this.normalise(rawValues);
    const seqLen = this.seqLen;

    // Sliding window — every window of seqLen becomes a training sample
    const sequences: number[][] = [];
    for (let i = 0; i <= normed.length - seqLen; i++) {
      sequences.push(normed.slice(i, i + seqLen));
    }

    const xs = tf.tensor3d(
      sequences.map(s => s.map(v => [v])),
      [sequences.length, seqLen, 1],
    );

    // Autoencoder target = flattened input
    const ys = tf.tensor2d(sequences, [sequences.length, seqLen]);
    // Dummy target for attention output (shape [batch, seqLen, 1]) — loss weight 0 so ignored
    const attDummy = tf.zeros([sequences.length, seqLen, 1]);

    if (!this.autoencoder) {
      this.autoencoder = this.buildAutoencoder();
    }

    await this.autoencoder.fit(xs, [ys, attDummy], {
      epochs,
      batchSize: Math.min(8, sequences.length),
      shuffle: true,
      verbose: 0,
      callbacks: {
        onEpochEnd: (epoch, logs) => {
          onProgress?.({
            epoch: epoch + 1,
            totalEpochs: epochs,
            loss: logs?.loss ?? 0,
          });
        },
      },
    });

    xs.dispose();
    ys.dispose();
    attDummy.dispose();

    this.trained = true;
  }

  // ─── Inference ──────────────────────────────────────────────────────────────

  async analyse(rawValues: number[]): Promise<AnomalyResult | null> {
    if (!this.autoencoder || !this.trained) return null;

    const seqLen = this.seqLen;
    const slice = rawValues.slice(-seqLen);
    if (slice.length < seqLen) return null;

    // Normalise using training stats
    const normed = slice.map(v => (v - this.mean) / this.std);
    const input = tf.tensor3d([normed.map(v => [v])], [1, seqLen, 1]);

    const [reconTensor, attTensor] = this.autoencoder.predict(input) as tf.Tensor[];

    const reconNormed = Array.from(await reconTensor.data());
    const attRaw = Array.from(await attTensor.data()); // [seqLen] after squeezing last dim

    input.dispose();
    reconTensor.dispose();
    attTensor.dispose();

    // De-normalise reconstruction
    const reconstructed = this.denormalise(reconNormed);

    // Per-step reconstruction error (anomaly score)
    const errors = slice.map((v, i) => Math.abs(v - (reconstructed[i] ?? v)));
    const maxErr = Math.max(...errors) || 1;
    const scores = errors.map(e => e / maxErr);

    // Attention weights (already softmax, squeeze the trailing dim)
    const attWeightsRaw = attRaw.slice(0, seqLen); // [seqLen]
    const attMax = Math.max(...attWeightsRaw) || 1;
    const attentionWeights = attWeightsRaw.map(w => w / attMax);

    // Trend: linear regression over last 5 points
    const window = slice.slice(-5);
    const n = window.length;
    const xMean = (n - 1) / 2;
    const yMean = window.reduce((a, b) => a + b, 0) / n;
    const slope = window.reduce((acc, y, i) => acc + (i - xMean) * (y - yMean), 0) /
      window.reduce((acc, _, i) => acc + (i - xMean) ** 2, 0) || 0;
    const slopeNorm = slope / (yMean || 1);
    const trendDirection: AnomalyResult["trendDirection"] =
      slopeNorm > 0.02 ? "rising" : slopeNorm < -0.02 ? "falling" : "stable";
    const trendConfidence = Math.min(Math.abs(slopeNorm) * 10, 1);

    // Predicted next = last reconstruction + slope
    const predictedNext = (reconstructed[seqLen - 1] ?? slice[slice.length - 1]) + slope;

    // Overall anomaly = weighted combination of mean error + max score
    const overallAnomalyScore = Math.min(
      0.7 * (errors.reduce((a, b) => a + b, 0) / errors.length / maxErr) + 0.3 * Math.max(...scores),
      1,
    );

    return {
      scores,
      attentionWeights,
      trendDirection,
      trendConfidence,
      overallAnomalyScore,
      predictedNext,
      reconstructed,
    };
  }

  dispose(): void {
    this.autoencoder?.dispose();
    this.autoencoder = null;
    this.trained = false;
  }

  // ─── Snapshot (for bagging) ──────────────────────────────────────────────────

  getMean() { return this.mean; }
  getStd()  { return this.std;  }

  // ─── Layer summary for display ───────────────────────────────────────────────

  static get minReadings(): number { return 10; }

  static layerSummary() {
    return [
      { name: "Input", shape: "[T, 1]", desc: "Normalised measurement sequence", color: "text-muted-foreground" },
      { name: "Conv1D (k=3)", shape: "[T, 32]", desc: "Short-scale: local spikes & step changes", color: "text-blue-400", path: "short" },
      { name: "Conv1D (k=7)", shape: "[T, 32]", desc: "Long-scale: gradients & contamination drift", color: "text-violet-400", path: "long" },
      { name: "Concat + Proj", shape: "[T, 32]", desc: "Dual-path merge via 1×1 convolution", color: "text-primary" },
      { name: "BiLSTM", shape: "[T, 32]", desc: "Bidirectional temporal context (fwd + bwd)", color: "text-yellow-400" },
      { name: "Attention", shape: "[T, 1]→[32]", desc: "Soft-weights: which readings drove anomaly", color: "text-orange-400" },
      { name: "Bottleneck", shape: "[16]", desc: "Compressed latent representation", color: "text-green-400" },
      { name: "Reconstruction", shape: "[T]", desc: "Re-synthesised sequence — error = anomaly", color: "text-red-400" },
    ];
  }
}

// ─── Bagging Ensemble ──────────────────────────────────────────────────────────
// Trains N independent DCA-BiLSTM detectors on bootstrap samples.
// Aggregates scores as mean ± std, giving uncertainty-quantified anomaly estimates.

export interface BaggingResult extends AnomalyResult {
  scoreStd: number[];       // Per-step std across the ensemble
  confidence: number;       // 1 - normalised mean std (how certain the ensemble is)
  lowerBound: number[];     // score - 1.5 * std (lower confidence bound)
  upperBound: number[];     // score + 1.5 * std (upper confidence bound)
}

export class BaggingDCABiLSTM {
  private detectors: DCABiLSTMDetector[] = [];
  private nEstimators: number;
  private seqLen: number;
  public trained = false;

  constructor(seqLen: number, nEstimators = 5) {
    this.seqLen = seqLen;
    this.nEstimators = nEstimators;
  }

  static get minReadings(): number { return 12; }  // Needs a bit more than base model

  async train(
    rawValues: number[],
    epochs = 30,
    onProgress?: (p: TrainingProgress & { estimator: number }) => void,
  ): Promise<void> {
    if (rawValues.length < BaggingDCABiLSTM.minReadings) return;

    this.dispose();

    const n = rawValues.length;
    // Deterministic bootstrap seeds
    const seeds = [42, 137, 271, 314, 999, 1618, 2718, 31415].slice(0, this.nEstimators);

    for (let i = 0; i < this.nEstimators; i++) {
      const seed = seeds[i]!;
      // Bootstrap: sample n values with replacement using a seeded LCG
      let s = seed >>> 0;
      const lcg = () => {
        s = Math.imul(s ^ (s >>> 16), 0x45d9f3b);
        s = Math.imul(s ^ (s >>> 16), 0x45d9f3b);
        s ^= s >>> 16;
        return (s >>> 0) / 0xffffffff;
      };
      const bootstrapped = Array.from({ length: n }, () => rawValues[Math.floor(lcg() * n)]!);

      const det = new DCABiLSTMDetector(this.seqLen);
      await det.train(bootstrapped, epochs, p =>
        onProgress?.({ ...p, totalEpochs: epochs * this.nEstimators, epoch: i * epochs + p.epoch, estimator: i + 1 }),
      );
      this.detectors.push(det);
    }
    this.trained = true;
  }

  async analyse(rawValues: number[]): Promise<BaggingResult | null> {
    if (!this.trained || !this.detectors.length) return null;

    const results = await Promise.all(this.detectors.map(d => d.analyse(rawValues)));
    const valid = results.filter((r): r is AnomalyResult => r !== null);
    if (!valid.length) return null;

    const T = valid[0]!.scores.length;
    const aggregate = (key: keyof Pick<AnomalyResult, "scores" | "attentionWeights" | "reconstructed">) => {
      const matrix = valid.map(r => r[key] as number[]);
      const mean = Array.from({ length: T }, (_, i) =>
        matrix.reduce((acc, row) => acc + (row[i] ?? 0), 0) / matrix.length,
      );
      const std = Array.from({ length: T }, (_, i) => {
        const vals = matrix.map(row => row[i] ?? 0);
        const m = mean[i]!;
        return Math.sqrt(vals.reduce((acc, v) => acc + (v - m) ** 2, 0) / vals.length);
      });
      return { mean, std };
    };

    const { mean: scores, std: scoreStd } = aggregate("scores");
    const { mean: attentionWeights } = aggregate("attentionWeights");
    const { mean: reconstructed } = aggregate("reconstructed");

    const lowerBound = scores.map((s, i) => Math.max(0, s - 1.5 * (scoreStd[i] ?? 0)));
    const upperBound = scores.map((s, i) => Math.min(1, s + 1.5 * (scoreStd[i] ?? 0)));

    const avgStd = scoreStd.reduce((a, b) => a + b, 0) / scoreStd.length;
    const confidence = Math.max(0, 1 - avgStd * 4);

    // Use majority vote for trend
    const trendCounts: Record<string, number> = {};
    for (const r of valid) trendCounts[r.trendDirection] = (trendCounts[r.trendDirection] ?? 0) + 1;
    const trendDirection = (Object.entries(trendCounts).sort((a, b) => b[1] - a[1])[0]![0]) as AnomalyResult["trendDirection"];
    const trendConfidence = valid.reduce((a, b) => a + b.trendConfidence, 0) / valid.length;
    const overallAnomalyScore = valid.reduce((a, b) => a + b.overallAnomalyScore, 0) / valid.length;
    const predictedNext = valid.reduce((a, b) => a + b.predictedNext, 0) / valid.length;

    return {
      scores, scoreStd, attentionWeights, reconstructed,
      lowerBound, upperBound, confidence,
      trendDirection, trendConfidence, overallAnomalyScore, predictedNext,
    };
  }

  dispose(): void {
    for (const d of this.detectors) d.dispose();
    this.detectors = [];
    this.trained = false;
  }
}
