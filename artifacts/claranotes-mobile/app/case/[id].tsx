import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Pressable,
  ActivityIndicator,
  Modal,
  TextInput,
  Alert,
  Platform,
  KeyboardAvoidingView,
} from 'react-native';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import {
  getCase,
  listOutputs,
  approveOutput,
  deleteOutput,
  createOutput,
  generateClinicalNote,
  generatePriorAuth,
  generateAppeal,
  generateSummary,
  type CnOutput,
  type CnGenerateResult,
} from '@/lib/api';

// ─── Types ─────────────────────────────────────────────────────────────────────

type GenerateType = 'clinical_note' | 'prior_auth' | 'appeal' | 'summary';

interface GenForm {
  rawNotes: string;
  procedureDescription: string;
  diagnosis: string;
  denialReason: string;
  documentText: string;
  patientRef: string;
  visitType: string;
  insurerName: string;
  clinicalJustification: string;
}

const EMPTY_FORM: GenForm = {
  rawNotes: '',
  procedureDescription: '',
  diagnosis: '',
  denialReason: '',
  documentText: '',
  patientRef: '',
  visitType: '',
  insurerName: '',
  clinicalJustification: '',
};

const TYPE_LABELS: Record<GenerateType, string> = {
  clinical_note: 'SOAP Note',
  prior_auth: 'Prior Auth',
  appeal: 'Appeal Letter',
  summary: 'Summary',
};

const TYPE_ICONS: Record<GenerateType, string> = {
  clinical_note: 'activity',
  prior_auth: 'shield',
  appeal: 'mail',
  summary: 'align-left',
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function StatusChip({
  status,
  colors,
}: {
  status: CnOutput['status'];
  colors: ReturnType<typeof useColors>;
}) {
  const cfg =
    status === 'approved'
      ? { bg: colors.successLight, fg: colors.success, label: 'Approved' }
      : status === 'exported'
      ? { bg: colors.accent, fg: colors.accentForeground, label: 'Exported' }
      : { bg: colors.draftLight, fg: colors.draft, label: 'Draft' };
  return (
    <View style={[styles.chip, { backgroundColor: cfg.bg }]}>
      <Text style={[styles.chipText, { color: cfg.fg }]}>{cfg.label}</Text>
    </View>
  );
}

function OutputCard({
  output,
  caseId,
  colors,
  onApprove,
  onDelete,
}: {
  output: CnOutput;
  caseId: number;
  colors: ReturnType<typeof useColors>;
  onApprove: () => void;
  onDelete: () => void;
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <View style={[styles.outputCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <Pressable onPress={() => setExpanded((v) => !v)} style={styles.outputCardHeader}>
        <View style={styles.outputCardMeta}>
          <Feather
            name={TYPE_ICONS[output.type] as 'activity'}
            size={15}
            color={colors.primary}
          />
          <Text style={[styles.outputCardType, { color: colors.foreground }]}>
            {TYPE_LABELS[output.type]}
          </Text>
          <StatusChip status={output.status} colors={colors} />
        </View>
        <Feather
          name={expanded ? 'chevron-up' : 'chevron-down'}
          size={18}
          color={colors.mutedForeground}
        />
      </Pressable>

      <Text style={[styles.outputDate, { color: colors.mutedForeground }]}>
        {formatDate(output.createdAt)}
        {output.approvedAt ? `  ·  Approved ${formatDate(output.approvedAt)}` : ''}
      </Text>

      {expanded && (
        <View style={[styles.outputContent, { borderTopColor: colors.border }]}>
          {/* AI disclosure */}
          <View style={[styles.disclosureBanner, { backgroundColor: colors.muted }]}>
            <Feather name="info" size={12} color={colors.mutedForeground} />
            <Text style={[styles.disclosureText, { color: colors.mutedForeground }]}>
              {output.aiDisclosure}
            </Text>
          </View>
          <Text style={[styles.outputText, { color: colors.foreground }]}>{output.content}</Text>
        </View>
      )}

      {(output.status === 'draft') && (
        <View style={[styles.outputActions, { borderTopColor: colors.border }]}>
          <Pressable
            onPress={onDelete}
            style={[styles.outputActionBtn, { borderColor: colors.border }]}
          >
            <Feather name="trash-2" size={14} color={colors.destructive} />
            <Text style={[styles.outputActionText, { color: colors.destructive }]}>Delete</Text>
          </Pressable>
          <Pressable
            onPress={onApprove}
            style={[styles.outputActionBtn, { backgroundColor: colors.primary, borderColor: colors.primary }]}
          >
            <Feather name="check" size={14} color="#fff" />
            <Text style={[styles.outputActionText, { color: '#fff' }]}>Approve</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

// ─── Generate Modal ───────────────────────────────────────────────────────────

function GenerateModal({
  visible,
  type,
  colors,
  insets,
  onClose,
  onSaveApprove,
}: {
  visible: boolean;
  type: GenerateType | null;
  colors: ReturnType<typeof useColors>;
  insets: ReturnType<typeof useSafeAreaInsets>;
  onClose: () => void;
  onSaveApprove: (result: CnGenerateResult) => Promise<void>;
}) {
  const [form, setForm] = useState<GenForm>(EMPTY_FORM);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<CnGenerateResult | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setForm(EMPTY_FORM);
    setLoading(false);
    setResult(null);
    setSaving(false);
    setError(null);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const setField = (key: keyof GenForm) => (val: string) =>
    setForm((f) => ({ ...f, [key]: val }));

  const handleGenerate = async () => {
    if (!type) return;
    setError(null);
    setLoading(true);
    try {
      let res: CnGenerateResult;
      if (type === 'clinical_note') {
        if (!form.rawNotes.trim()) throw new Error('Visit notes are required');
        res = await generateClinicalNote({
          rawNotes: form.rawNotes,
          patientRef: form.patientRef || undefined,
          visitType: form.visitType || undefined,
        });
      } else if (type === 'prior_auth') {
        if (!form.procedureDescription.trim()) throw new Error('Procedure description is required');
        if (!form.diagnosis.trim()) throw new Error('Diagnosis is required');
        res = await generatePriorAuth({
          procedureDescription: form.procedureDescription,
          diagnosis: form.diagnosis,
          clinicalJustification: form.clinicalJustification || undefined,
          insurerName: form.insurerName || undefined,
          patientRef: form.patientRef || undefined,
        });
      } else if (type === 'appeal') {
        if (!form.denialReason.trim()) throw new Error('Denial reason is required');
        if (!form.procedureDescription.trim()) throw new Error('Procedure description is required');
        res = await generateAppeal({
          denialReason: form.denialReason,
          procedureDescription: form.procedureDescription,
          clinicalJustification: form.clinicalJustification || undefined,
          insurerName: form.insurerName || undefined,
          patientRef: form.patientRef || undefined,
        });
      } else {
        if (!form.documentText.trim()) throw new Error('Document text is required');
        res = await generateSummary({
          documentText: form.documentText,
          patientRef: form.patientRef || undefined,
        });
      }
      setResult(res);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Generation failed. Please try again.';
      setError(msg);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveApprove = async () => {
    if (!result) return;
    setSaving(true);
    try {
      await onSaveApprove(result);
      reset();
      onClose();
    } catch {
      setError('Could not save output. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  if (!type) return null;

  const bottomPad = Platform.OS === 'web' ? 34 : insets.bottom;
  const topPad = Platform.OS === 'web' ? 67 : insets.top;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={[styles.modalContainer, { backgroundColor: colors.background }]}>
          {/* Modal header */}
          <View
            style={[
              styles.modalHeader,
              { borderBottomColor: colors.border, paddingTop: topPad + 16 },
            ]}
          >
            <Pressable onPress={handleClose} style={styles.modalCloseBtn}>
              <Feather name="x" size={20} color={colors.mutedForeground} />
            </Pressable>
            <Text style={[styles.modalTitle, { color: colors.foreground }]}>
              Generate {TYPE_LABELS[type]}
            </Text>
            <View style={{ width: 32 }} />
          </View>

          <ScrollView
            style={styles.modalScroll}
            contentContainerStyle={[styles.modalContent, { paddingBottom: bottomPad + 24 }]}
            keyboardShouldPersistTaps="handled"
          >
            {/* AI Disclosure */}
            <View style={[styles.disclosureBanner, { backgroundColor: colors.muted, marginBottom: 16 }]}>
              <Feather name="info" size={12} color={colors.mutedForeground} />
              <Text style={[styles.disclosureText, { color: colors.mutedForeground }]}>
                Sample data only · AI-assisted · Human review required before use
              </Text>
            </View>

            {/* Form fields by type */}
            {type === 'clinical_note' && (
              <>
                <Field label="Visit Notes *" colors={colors}>
                  <TextInput
                    style={[styles.textArea, { backgroundColor: colors.card, borderColor: colors.border, color: colors.foreground }]}
                    placeholder="Paste raw visit notes or transcript…"
                    placeholderTextColor={colors.mutedForeground}
                    multiline
                    numberOfLines={6}
                    value={form.rawNotes}
                    onChangeText={setField('rawNotes')}
                    editable={!loading && !result}
                  />
                </Field>
                <Field label="Visit Type" colors={colors}>
                  <TextInput
                    style={[styles.input, { backgroundColor: colors.card, borderColor: colors.border, color: colors.foreground }]}
                    placeholder="e.g. Follow-up, Initial visit"
                    placeholderTextColor={colors.mutedForeground}
                    value={form.visitType}
                    onChangeText={setField('visitType')}
                    editable={!loading && !result}
                  />
                </Field>
                <Field label="Patient Reference" colors={colors}>
                  <TextInput
                    style={[styles.input, { backgroundColor: colors.card, borderColor: colors.border, color: colors.foreground }]}
                    placeholder="De-identified reference (no real PHI)"
                    placeholderTextColor={colors.mutedForeground}
                    value={form.patientRef}
                    onChangeText={setField('patientRef')}
                    editable={!loading && !result}
                  />
                </Field>
              </>
            )}

            {type === 'prior_auth' && (
              <>
                <Field label="Procedure Description *" colors={colors}>
                  <TextInput
                    style={[styles.textArea, { backgroundColor: colors.card, borderColor: colors.border, color: colors.foreground }]}
                    placeholder="Describe the procedure or treatment requiring authorization…"
                    placeholderTextColor={colors.mutedForeground}
                    multiline
                    numberOfLines={4}
                    value={form.procedureDescription}
                    onChangeText={setField('procedureDescription')}
                    editable={!loading && !result}
                  />
                </Field>
                <Field label="Diagnosis *" colors={colors}>
                  <TextInput
                    style={[styles.input, { backgroundColor: colors.card, borderColor: colors.border, color: colors.foreground }]}
                    placeholder="ICD-10 code or diagnosis description"
                    placeholderTextColor={colors.mutedForeground}
                    value={form.diagnosis}
                    onChangeText={setField('diagnosis')}
                    editable={!loading && !result}
                  />
                </Field>
                <Field label="Clinical Justification" colors={colors}>
                  <TextInput
                    style={[styles.textArea, { backgroundColor: colors.card, borderColor: colors.border, color: colors.foreground }]}
                    placeholder="Supporting clinical rationale…"
                    placeholderTextColor={colors.mutedForeground}
                    multiline
                    numberOfLines={3}
                    value={form.clinicalJustification}
                    onChangeText={setField('clinicalJustification')}
                    editable={!loading && !result}
                  />
                </Field>
                <Field label="Insurer Name" colors={colors}>
                  <TextInput
                    style={[styles.input, { backgroundColor: colors.card, borderColor: colors.border, color: colors.foreground }]}
                    placeholder="e.g. BlueCross BlueShield"
                    placeholderTextColor={colors.mutedForeground}
                    value={form.insurerName}
                    onChangeText={setField('insurerName')}
                    editable={!loading && !result}
                  />
                </Field>
              </>
            )}

            {type === 'appeal' && (
              <>
                <Field label="Denial Reason *" colors={colors}>
                  <TextInput
                    style={[styles.textArea, { backgroundColor: colors.card, borderColor: colors.border, color: colors.foreground }]}
                    placeholder="Insurer's stated reason for denial…"
                    placeholderTextColor={colors.mutedForeground}
                    multiline
                    numberOfLines={3}
                    value={form.denialReason}
                    onChangeText={setField('denialReason')}
                    editable={!loading && !result}
                  />
                </Field>
                <Field label="Procedure Description *" colors={colors}>
                  <TextInput
                    style={[styles.textArea, { backgroundColor: colors.card, borderColor: colors.border, color: colors.foreground }]}
                    placeholder="Procedure that was denied…"
                    placeholderTextColor={colors.mutedForeground}
                    multiline
                    numberOfLines={3}
                    value={form.procedureDescription}
                    onChangeText={setField('procedureDescription')}
                    editable={!loading && !result}
                  />
                </Field>
                <Field label="Clinical Justification" colors={colors}>
                  <TextInput
                    style={[styles.textArea, { backgroundColor: colors.card, borderColor: colors.border, color: colors.foreground }]}
                    placeholder="Medical necessity arguments…"
                    placeholderTextColor={colors.mutedForeground}
                    multiline
                    numberOfLines={3}
                    value={form.clinicalJustification}
                    onChangeText={setField('clinicalJustification')}
                    editable={!loading && !result}
                  />
                </Field>
                <Field label="Insurer Name" colors={colors}>
                  <TextInput
                    style={[styles.input, { backgroundColor: colors.card, borderColor: colors.border, color: colors.foreground }]}
                    placeholder="e.g. UnitedHealth Group"
                    placeholderTextColor={colors.mutedForeground}
                    value={form.insurerName}
                    onChangeText={setField('insurerName')}
                    editable={!loading && !result}
                  />
                </Field>
              </>
            )}

            {type === 'summary' && (
              <>
                <Field label="Document Text *" colors={colors}>
                  <TextInput
                    style={[styles.textArea, { backgroundColor: colors.card, borderColor: colors.border, color: colors.foreground }]}
                    placeholder="Paste referral, discharge summary, lab report…"
                    placeholderTextColor={colors.mutedForeground}
                    multiline
                    numberOfLines={8}
                    value={form.documentText}
                    onChangeText={setField('documentText')}
                    editable={!loading && !result}
                  />
                </Field>
                <Field label="Patient Reference" colors={colors}>
                  <TextInput
                    style={[styles.input, { backgroundColor: colors.card, borderColor: colors.border, color: colors.foreground }]}
                    placeholder="De-identified reference (no real PHI)"
                    placeholderTextColor={colors.mutedForeground}
                    value={form.patientRef}
                    onChangeText={setField('patientRef')}
                    editable={!loading && !result}
                  />
                </Field>
              </>
            )}

            {/* Error */}
            {error && (
              <View style={[styles.errorBanner, { backgroundColor: '#FEE2E2', borderColor: '#FECACA' }]}>
                <Feather name="alert-circle" size={14} color={colors.destructive} />
                <Text style={[styles.errorBannerText, { color: colors.destructive }]}>{error}</Text>
              </View>
            )}

            {/* Generate button */}
            {!result && (
              <Pressable
                onPress={handleGenerate}
                disabled={loading}
                style={({ pressed }) => [
                  styles.generateBtn,
                  { backgroundColor: colors.primary, opacity: loading || pressed ? 0.7 : 1 },
                ]}
              >
                {loading ? (
                  <>
                    <ActivityIndicator size="small" color="#fff" />
                    <Text style={styles.generateBtnText}>Generating…</Text>
                  </>
                ) : (
                  <>
                    <Feather name="zap" size={16} color="#fff" />
                    <Text style={styles.generateBtnText}>Generate</Text>
                  </>
                )}
              </Pressable>
            )}

            {/* Result */}
            {result && (
              <View style={[styles.resultBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View style={styles.resultHeader}>
                  <Feather name="check-circle" size={15} color={colors.success} />
                  <Text style={[styles.resultHeaderText, { color: colors.success }]}>
                    Generated · Review before approving
                  </Text>
                </View>

                {result.uncertaintyFlags.length > 0 && (
                  <View style={[styles.flagsBanner, { backgroundColor: colors.warningLight }]}>
                    <Feather name="alert-triangle" size={12} color={colors.warning} />
                    <Text style={[styles.flagsText, { color: colors.warning }]}>
                      Low-confidence items: {result.uncertaintyFlags.join(', ')}
                    </Text>
                  </View>
                )}

                <Text style={[styles.resultText, { color: colors.foreground }]}>{result.content}</Text>

                <View style={styles.resultActions}>
                  <Pressable
                    onPress={() => setResult(null)}
                    style={[styles.resultActionBtn, { borderColor: colors.border }]}
                  >
                    <Feather name="refresh-cw" size={14} color={colors.foreground} />
                    <Text style={[styles.resultActionText, { color: colors.foreground }]}>Regenerate</Text>
                  </Pressable>
                  <Pressable
                    onPress={handleSaveApprove}
                    disabled={saving}
                    style={({ pressed }) => [
                      styles.resultActionBtn,
                      { backgroundColor: colors.primary, borderColor: colors.primary, opacity: saving || pressed ? 0.7 : 1 },
                    ]}
                  >
                    {saving ? (
                      <ActivityIndicator size="small" color="#fff" />
                    ) : (
                      <Feather name="check" size={14} color="#fff" />
                    )}
                    <Text style={[styles.resultActionText, { color: '#fff' }]}>
                      {saving ? 'Saving…' : 'Save & Approve'}
                    </Text>
                  </Pressable>
                </View>
              </View>
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function Field({
  label,
  children,
  colors,
}: {
  label: string;
  children: React.ReactNode;
  colors: ReturnType<typeof useColors>;
}) {
  return (
    <View style={styles.fieldGroup}>
      <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>{label}</Text>
      {children}
    </View>
  );
}

// ─── Main Screen ──────────────────────────────────────────────────────────────

export default function CaseWorkspaceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const caseId = Number(id);
  const colors = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();

  const [genModal, setGenModal] = useState<{ visible: boolean; type: GenerateType | null }>({
    visible: false,
    type: null,
  });

  const { data: caseData, isLoading: caseLoading } = useQuery({
    queryKey: ['cn-case', caseId],
    queryFn: () => getCase(caseId),
    enabled: !!caseId,
  });

  const { data: outputs, isLoading: outputsLoading, refetch: refetchOutputs } = useQuery({
    queryKey: ['cn-outputs', caseId],
    queryFn: () => listOutputs(caseId),
    enabled: !!caseId,
  });

  const approveMutation = useMutation({
    mutationFn: ({ outputId }: { outputId: number }) => approveOutput(caseId, outputId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cn-outputs', caseId] });
      queryClient.invalidateQueries({ queryKey: ['cn-case', caseId] });
      queryClient.invalidateQueries({ queryKey: ['cn-dashboard'] });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: ({ outputId }: { outputId: number }) => deleteOutput(caseId, outputId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cn-outputs', caseId] });
      queryClient.invalidateQueries({ queryKey: ['cn-case', caseId] });
      queryClient.invalidateQueries({ queryKey: ['cn-dashboard'] });
    },
  });

  const handleSaveApprove = useCallback(
    async (result: CnGenerateResult) => {
      const created = await createOutput(caseId, {
        type: result.outputType,
        content: result.content,
        aiModel: result.aiModel,
      });
      await approveOutput(caseId, created.id);
      queryClient.invalidateQueries({ queryKey: ['cn-outputs', caseId] });
      queryClient.invalidateQueries({ queryKey: ['cn-case', caseId] });
      queryClient.invalidateQueries({ queryKey: ['cn-dashboard'] });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    },
    [caseId, queryClient],
  );

  const openGenModal = (type: GenerateType) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setGenModal({ visible: true, type });
  };

  const closeGenModal = () => setGenModal({ visible: false, type: null });

  const isLoading = caseLoading || outputsLoading;
  const bottomPad = Platform.OS === 'web' ? 34 : insets.bottom;

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomPad + 24 }]}
        showsVerticalScrollIndicator={false}
      >
        {isLoading && (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.primary} />
          </View>
        )}

        {!isLoading && caseData && (
          <>
            {/* Case info card */}
            <View style={[styles.caseCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.caseCardTitle, { color: colors.foreground }]}>{caseData.name}</Text>
              {caseData.description ? (
                <Text style={[styles.caseCardDesc, { color: colors.mutedForeground }]}>
                  {caseData.description}
                </Text>
              ) : null}
              <View style={styles.caseCardStats}>
                <View style={styles.caseCardStat}>
                  <Text style={[styles.caseCardStatNum, { color: colors.primary }]}>
                    {caseData.outputCount}
                  </Text>
                  <Text style={[styles.caseCardStatLabel, { color: colors.mutedForeground }]}>
                    outputs
                  </Text>
                </View>
                <View style={[styles.caseCardDivider, { backgroundColor: colors.border }]} />
                <View style={styles.caseCardStat}>
                  <Text
                    style={[
                      styles.caseCardStatNum,
                      { color: caseData.pendingApprovals > 0 ? colors.warning : colors.mutedForeground },
                    ]}
                  >
                    {caseData.pendingApprovals}
                  </Text>
                  <Text style={[styles.caseCardStatLabel, { color: colors.mutedForeground }]}>
                    pending
                  </Text>
                </View>
                <View style={[styles.caseCardDivider, { backgroundColor: colors.border }]} />
                <View style={styles.caseCardStat}>
                  <Text style={[styles.caseCardStatLabel, { color: colors.mutedForeground }]}>
                    Updated
                  </Text>
                  <Text style={[styles.caseCardStatLabel, { color: colors.mutedForeground }]}>
                    {formatDate(caseData.updatedAt)}
                  </Text>
                </View>
              </View>
            </View>

            {/* Generate section */}
            <Text style={[styles.sectionHeader, { color: colors.foreground }]}>Generate</Text>
            <View style={styles.generateGrid}>
              {(Object.keys(TYPE_LABELS) as GenerateType[]).map((type) => (
                <Pressable
                  key={type}
                  onPress={() => openGenModal(type)}
                  style={({ pressed }) => [
                    styles.generateTile,
                    {
                      backgroundColor: colors.card,
                      borderColor: colors.border,
                      opacity: pressed ? 0.75 : 1,
                    },
                  ]}
                >
                  <View style={[styles.generateTileIcon, { backgroundColor: colors.accent }]}>
                    <Feather name={TYPE_ICONS[type] as 'activity'} size={20} color={colors.primary} />
                  </View>
                  <Text style={[styles.generateTileLabel, { color: colors.foreground }]}>
                    {TYPE_LABELS[type]}
                  </Text>
                </Pressable>
              ))}
            </View>

            {/* Outputs section */}
            {outputs && outputs.length > 0 && (
              <>
                <Text style={[styles.sectionHeader, { color: colors.foreground }]}>Outputs</Text>
                {outputs.map((output) => (
                  <OutputCard
                    key={output.id}
                    output={output}
                    caseId={caseId}
                    colors={colors}
                    onApprove={() => {
                      Alert.alert('Approve Output', 'Mark this draft as clinician-approved?', [
                        { text: 'Cancel', style: 'cancel' },
                        {
                          text: 'Approve',
                          onPress: () => approveMutation.mutate({ outputId: output.id }),
                        },
                      ]);
                    }}
                    onDelete={() => {
                      Alert.alert('Delete Output', 'Delete this draft output?', [
                        { text: 'Cancel', style: 'cancel' },
                        {
                          text: 'Delete',
                          style: 'destructive',
                          onPress: () => deleteMutation.mutate({ outputId: output.id }),
                        },
                      ]);
                    }}
                  />
                ))}
              </>
            )}

            {outputs && outputs.length === 0 && (
              <View style={[styles.noOutputs, { borderColor: colors.border }]}>
                <Feather name="file-plus" size={28} color={colors.mutedForeground} />
                <Text style={[styles.noOutputsText, { color: colors.mutedForeground }]}>
                  No outputs yet — tap a Generate button above
                </Text>
              </View>
            )}
          </>
        )}
      </ScrollView>

      <GenerateModal
        visible={genModal.visible}
        type={genModal.type}
        colors={colors}
        insets={insets}
        onClose={closeGenModal}
        onSaveApprove={handleSaveApprove}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scrollContent: { padding: 16 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 60 },

  // Case card
  caseCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 18,
    marginBottom: 20,
  },
  caseCardTitle: { fontSize: 20, fontFamily: 'Inter_700Bold', letterSpacing: -0.3 },
  caseCardDesc: { fontSize: 14, fontFamily: 'Inter_400Regular', marginTop: 6, lineHeight: 20 },
  caseCardStats: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
    gap: 16,
  },
  caseCardStat: { alignItems: 'center', gap: 2 },
  caseCardStatNum: { fontSize: 22, fontFamily: 'Inter_700Bold' },
  caseCardStatLabel: { fontSize: 11, fontFamily: 'Inter_400Regular' },
  caseCardDivider: { width: 1, height: 28 },

  // Generate grid
  sectionHeader: {
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
    letterSpacing: 0.3,
    textTransform: 'uppercase',
    marginBottom: 10,
    marginLeft: 2,
  },
  generateGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 24,
  },
  generateTile: {
    flex: 1,
    minWidth: '44%',
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    alignItems: 'center',
    gap: 10,
  },
  generateTileIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  generateTileLabel: { fontSize: 13, fontFamily: 'Inter_600SemiBold', textAlign: 'center' },

  // Output cards
  outputCard: {
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 10,
    overflow: 'hidden',
  },
  outputCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
  },
  outputCardMeta: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  outputCardType: { fontSize: 14, fontFamily: 'Inter_600SemiBold' },
  outputDate: { fontSize: 11, fontFamily: 'Inter_400Regular', paddingHorizontal: 14, paddingBottom: 8 },
  outputContent: { borderTopWidth: 1, padding: 14, gap: 10 },
  outputText: { fontSize: 13, fontFamily: 'Inter_400Regular', lineHeight: 20 },
  outputActions: {
    flexDirection: 'row',
    gap: 10,
    padding: 12,
    borderTopWidth: 1,
  },
  outputActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 8,
    borderWidth: 1,
  },
  outputActionText: { fontSize: 13, fontFamily: 'Inter_600SemiBold' },

  chip: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  chipText: { fontSize: 11, fontFamily: 'Inter_600SemiBold' },

  noOutputs: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: 12,
    padding: 28,
    alignItems: 'center',
    gap: 10,
  },
  noOutputsText: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    textAlign: 'center',
    lineHeight: 18,
  },

  // Generate modal
  modalContainer: { flex: 1 },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomWidth: 1,
  },
  modalCloseBtn: { padding: 4 },
  modalTitle: { fontSize: 17, fontFamily: 'Inter_600SemiBold' },
  modalScroll: { flex: 1 },
  modalContent: { padding: 16, gap: 4 },

  fieldGroup: { marginBottom: 14 },
  fieldLabel: { fontSize: 12, fontFamily: 'Inter_600SemiBold', marginBottom: 6, letterSpacing: 0.3, textTransform: 'uppercase' },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
  },
  textArea: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    minHeight: 100,
    textAlignVertical: 'top',
  },

  disclosureBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    borderRadius: 8,
    padding: 10,
  },
  disclosureText: { fontSize: 11, fontFamily: 'Inter_400Regular', flex: 1, lineHeight: 16 },

  errorBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
    marginTop: 4,
  },
  errorBannerText: { fontSize: 13, fontFamily: 'Inter_400Regular', flex: 1, lineHeight: 18 },

  generateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 12,
    marginTop: 8,
  },
  generateBtnText: { color: '#fff', fontSize: 15, fontFamily: 'Inter_600SemiBold' },

  resultBox: {
    borderWidth: 1,
    borderRadius: 12,
    marginTop: 8,
    overflow: 'hidden',
  },
  resultHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 12,
  },
  resultHeaderText: { fontSize: 13, fontFamily: 'Inter_600SemiBold' },
  flagsBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    paddingHorizontal: 12,
    paddingBottom: 10,
  },
  flagsText: { fontSize: 11, fontFamily: 'Inter_400Regular', flex: 1, lineHeight: 16 },
  resultText: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    lineHeight: 20,
    padding: 12,
    paddingTop: 0,
  },
  resultActions: {
    flexDirection: 'row',
    gap: 10,
    padding: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.06)',
  },
  resultActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
  },
  resultActionText: { fontSize: 13, fontFamily: 'Inter_600SemiBold' },
});
