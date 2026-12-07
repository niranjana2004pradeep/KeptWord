
import React, {useEffect, useState } from "react";
import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
  useAudioPlayer,
  useAudioPlayerStatus,
} from "expo-audio";
import {
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
  Pressable,
  TextInput,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import AuthGate from "./AuthGate";
import { uploadAudio } from "./uploadAudio";
import {
  requestTranscription,
  getTranscriptionStatus,
  extractCommitments,
  type ExtractedCommitment,
} from "./awsApi";
type Tab = "Home" | "Clients" | "Record" | "Reminders";
type Commitment = {
  id: string;
  title: string;
  client: string;
  promisedBy: string;
  promisedTo: string;
  dueDate: string | null;
  status: "pending" | "completed";
};

const C = {
  bg: "#F5F7FA",
  white: "#FFFFFF",
  navy: "#172B4D",
  teal: "#0D9488",
  muted: "#718096",
  border: "#E5EAF0",
  pale: "#E0F5F1",
};

export default function App() {
  const [recordingStartedAt, setRecordingStartedAt] = useState<string | null>(null);
  const [selectedClients, setSelectedClients] = useState<
    Record<number, string>
  >({});
  const [editedCommitments, setEditedCommitments] = useState<
    Record<number, Partial<ExtractedCommitment>>
  >({});
  const [tab, setTab] = useState<Tab>("Home");
  const [commitments, setCommitments] = useState<Commitment[]>([
    {
      id: "1",
      title: "Send the project proposal",
      client: "Aarav Thomas",
      promisedBy: "You",
      promisedTo: "Aarav Thomas",
      dueDate: "2026-11-12",
      status: "pending",
    },
    {
      id: "2",
      title: "Confirm the meeting date",
      client: "Maya Joseph",
      promisedBy: "You",
      promisedTo: "Maya Joseph",
      dueDate: "2026-11-15",
      status: "pending",
    },
  ]);
  const [newTitle, setNewTitle] = useState("");
  const [newClient, setNewClient] = useState("");
  const [newPromisedBy, setNewPromisedBy] = useState("You");
  const [newPromisedTo, setNewPromisedTo] = useState("");
  const [newDueDate, setNewDueDate] = useState("");
  function toggleCommitmentStatus(id: string) {
    setCommitments((current) =>
      current.map((commitment) =>
        commitment.id === id
          ? {
              ...commitment,
              status:
                commitment.status === "pending"
                  ? "completed"
                  : "pending",
            }
          : commitment
      )
    );
  }
  function addCommitment() {
    if (
      !newTitle.trim() ||
      !newClient.trim() ||
      !newPromisedBy.trim() ||
      !newPromisedTo.trim()
    ) {
      return;
    }

    const newCommitment: Commitment = {
      id: Date.now().toString(),
      title: newTitle.trim(),
      client: newClient.trim(),
      promisedBy: newPromisedBy.trim(),
      promisedTo: newPromisedTo.trim(),
      dueDate: newDueDate.trim() || null,
      status: "pending",
    };
    setCommitments((current) => [
      newCommitment,
      ...current,
    ]);
    setNewTitle("");
    setNewClient("");
    setNewPromisedBy("You");
    setNewPromisedTo("");
    setNewDueDate("");
  }
    function approveExtractedCommitment(
      item: ExtractedCommitment,
      clientName: string,
      index: number
    ) {
      if (!clientName.trim()) {
        return;
      }
      const edited = editedCommitments[index] ?? {};
      const newCommitment: Commitment = {
        id: Date.now().toString(),
        title: edited.task ?? item.task,
        client: clientName.trim(),
        promisedBy:
          edited.promised_by?.trim() ||
          item.promised_by ||
          "Not identified",
        promisedTo:
          edited.promised_to?.trim() ||
          item.promised_to ||
          "Not identified",
        dueDate:
          edited.due_date === undefined
            ? item.due_date
            : edited.due_date,
        status: "pending",
      };
      setCommitments((current) => [
        newCommitment,
        ...current,
      ]);
      setExtractedCommitments((current) =>
        current.filter((_, currentIndex) => currentIndex !== index)
      );
      setSelectedClients((current) => {
        const updated = { ...current };
        delete updated[index];
        return updated;
      });
    }
  const [consentConfirmed, setConsentConfirmed] = useState(false);
  const [recordingUri, setRecordingUri] = useState<string | null>(null);
  const [audioMessage, setAudioMessage] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [transcriptionRecordingId, setTranscriptionRecordingId] = useState<string | null>(null);
  const [transcriptionStatus, setTranscriptionStatus] = useState<
    "IDLE" | "QUEUED" | "IN_PROGRESS" | "COMPLETED" | "FAILED" | "ERROR"
  >("IDLE");
  const [transcriptText, setTranscriptText] = useState("");
  const [transcriptionError, setTranscriptionError] = useState("");
  const [extractedCommitments, setExtractedCommitments] = useState<ExtractedCommitment[]>([]);
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractionError, setExtractionError] = useState("");
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(recorder);

  const player = useAudioPlayer(recordingUri);
  const playerStatus = useAudioPlayerStatus(player);

  useEffect(() => {
     if (
      !transcriptionRecordingId ||!["QUEUED", "IN_PROGRESS"].includes(transcriptionStatus)
    ) {
      return;
    }
    let cancelled = false;
    let timeout: ReturnType<typeof setTimeout>;

    const checkTranscription = async () => {
      try {
        const result = await getTranscriptionStatus(
          transcriptionRecordingId
        );
        if (cancelled) return;
        if (result.status === "COMPLETED") {
          setTranscriptText(result.transcript ?? "");
          setTranscriptionStatus("COMPLETED");
          return;
        }
        if (result.status === "FAILED") {
          setTranscriptionError(
            result.error ?? "Transcription failed."
          );
          setTranscriptionStatus("FAILED");
          return;
        }
        setTranscriptionStatus(result.status);
        timeout = setTimeout(checkTranscription, 4000);
      } catch (error) {
        if (cancelled) return;
        setTranscriptionError(
          error instanceof Error
            ? error.message
            : "Could not retrieve transcription."
        );
        setTranscriptionStatus("ERROR");
      }
    };

    timeout = setTimeout(checkTranscription, 3000);
    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [transcriptionRecordingId, transcriptionStatus]);


  async function handleExtractCommitments() {
    if (!transcriptionRecordingId) {
      setExtractionError("No recording is available for extraction.");
      return;
    }
    try {
      setIsExtracting(true);
      setExtractionError("");
      setExtractedCommitments([]);

      const result = await extractCommitments(transcriptionRecordingId, recordingStartedAt);
      setExtractedCommitments(result.commitments);

    } catch (error) {
      setExtractionError(
        error instanceof Error
          ? error.message
          : "Could not extract commitments."
      );
    } finally {
      setIsExtracting(false);
    }
  }
  useEffect(() => {
    if (playerStatus.didJustFinish) {
      setAudioMessage("Playback finished.");
    }
  }, [playerStatus.didJustFinish]);
  async function startRecording() {
    if (!consentConfirmed) {
      setAudioMessage("Please confirm consent before recording.");
      return;
    }
    try {
      setIsBusy(true);
      setAudioMessage("");

      const permission =
        await AudioModule.requestRecordingPermissionsAsync();


      if (!permission.granted) {
        setAudioMessage("Microphone permission was not granted.");
        return;
      }
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });
      await recorder.prepareToRecordAsync();
      recorder.record();

      setRecordingUri(null);
      setRecordingStartedAt(new Date().toISOString());
      setAudioMessage("Recording in progress...");
    } catch (error) {
      setAudioMessage("Could not start recording. Please try again.");
      console.error("Start recording error:", error);
    } finally {
      setIsBusy(false);
    }
  }
  async function stopRecording() {
    try {
      setIsBusy(true);
      setAudioMessage("Stopping recording...");

      await recorder.stop();

      const uri = recorder.uri;
      await setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true,
      });
      if (!uri) {
        setAudioMessage("Recording stopped, but no audio file was found");
        return;
      }
      setRecordingUri(uri);
      setAudioMessage("Recording saved. Uploading to AWS...");

      const result = await uploadAudio(uri);
      setAudioMessage(`Upload successful! Recording ID: ${result.recordingId}`);

      console.log("AWS upload completed:", result.recordingId);

      setAudioMessage("Requesting transcription from AWS...");
      try{
        const transcription = await requestTranscription(result.recordingId);
        setTranscriptionRecordingId(result.recordingId);
        setTranscriptionStatus("IN_PROGRESS");
        setTranscriptText("");
        setTranscriptionError("");
        console.log(
          "Transcription job started:",
          transcription.jobName
        );
        setAudioMessage(
          `Upload successful! Transcription started. Job: ${transcription.jobName}`
        );
      } catch (transcriptionError) {
        setTranscriptionStatus("ERROR");
        setTranscriptionError(
          transcriptionError instanceof Error
            ? transcriptionError.message
            : "Could not start transcription."
        );
        console.error(
          "Transcription start error:",
          transcriptionError
        );
        setAudioMessage(
          `Audio uploaded successfully, but transcription could not start: ${
            transcriptionError instanceof Error
              ? transcriptionError.message
              : "Please try again."
          }`
        );
      }
    } catch (error) {
      console.error("Recording or upload error:", error);
      setAudioMessage(
        error instanceof Error
          ? 'upload failed: ' + error.message
          : "Recording upload failed. Please try again."
      );
    } finally {
      setIsBusy(false);
    }
  }
  async function playRecording() {
    if (!recordingUri) {
      setAudioMessage("Record a clip first.");
      return;
    }

    try {
      await setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true,
      });
      await player.seekTo(0); // rewind so a second play starts from the beginning
      player.play();
      setAudioMessage("Playing your recording...");
    } catch (error) {
      setAudioMessage("Could not play this recording.");
      console.error("Playback error:", error);
    }
  }
  const navItems: { name: Tab; symbol: string }[] = [
    { name: "Home", symbol: "⌂" },
    { name: "Clients", symbol: "♙" },
    { name: "Record", symbol: "●" },
    { name: "Reminders", symbol: "◷" },
  ];

  function renderScreen() {
    switch (tab) {
      case "Clients":
        return (
          <>
            <Text style={s.heading}>Your clients</Text>
            <Text style={s.subtitle}>
              Keep every conversation connected to the right person.
            </Text>

            <View style={s.card}>
              <Text style={s.cardTitle}>Aarav Thomas</Text>
              <Text style={s.muted}>Consulting · Sample client</Text>
              <Text style={s.body}>Last conversation: Project planning</Text>
            </View>

            <View style={s.card}>
              <Text style={s.cardTitle}>Maya Joseph</Text>
              <Text style={s.muted}>Real estate · Sample client</Text>
              <Text style={s.body}>Last conversation: Property follow-up</Text>
            </View>

            <Text style={s.note}>
              Sample data only. We will add client creation and storage later.
            </Text>
          </>
        );

      case "Record":
        return (
          <>
            <Text style={s.heading}>Record a conversation</Text>
            <Text style={s.subtitle}>
              Capture important details and turn promises into actions.
            </Text>

            <View style={s.recordCard}>
              <View style={s.micCircle}>
                <Text style={s.micSymbol}>
                  {recorderState.isRecording ? "●" : "🎙"}
                </Text>
              </View>

              <Text style={s.cardTitle}>
                {recorderState.isRecording
                  ? "Recording in progress"
                  : "Ready when you are"}
              </Text>
              <Text style={s.muted}>
                {Math.floor((recorderState.durationMillis ?? 0) / 60000)
                  .toString()
                  .padStart(2, "0")}
                :
                {Math.floor(
                  ((recorderState.durationMillis ?? 0) % 60000) / 1000
                )
                  .toString()
                  .padStart(2, "0")}
              </Text>
              <Pressable
                disabled={isBusy}
                style={[
                  s.primaryButton,
                  {
                    alignSelf: "stretch",
                    marginTop: 20,
                    marginBottom: 12,
                    opacity: isBusy ? 0.6 : 1,
                  },
                ]}
                onPress={
                  recorderState.isRecording
                    ? stopRecording
                    : startRecording
                }
              >
                <Text style={s.primaryButtonText}>
                  {isBusy
                    ? "Please wait..."
                    : recorderState.isRecording
                      ? "Stop recording"
                      : "Start recording"}
                </Text>
              </Pressable>

              {recordingUri && !recorderState.isRecording && (
                <Pressable
                  style={[s.card,{alignSelf: "stretch", marginBottom: 0 }]}
                  onPress={playRecording}
                >
                  <Text style={s.cardTitle}>
                    {playerStatus.playing
                      ? "Playing recording..."
                      : "▶  Play recording"}
                  </Text>
                  <Text style={s.muted}>
                    Audio is stored temporarily on this device. It will be lost if you close the app.
                  </Text>
                </Pressable>
              )}
              {!!audioMessage && (
                <Text style={[s.note, { marginTop: 14 }]}>
                  {audioMessage}
                </Text>
              )}
              {transcriptionRecordingId && (
                <View style={[s.card, { marginTop: 16 }]}>
                  <Text style={s.cardTitle}>
                    Conversation transcript
                  </Text>
                  <Text style={s.muted}>
                    Status: {transcriptionStatus}
                  </Text>
                  {transcriptionStatus === "COMPLETED" && (
                    <Text style={[s.body, { marginTop: 12 }]}>
                      {transcriptText || "No transcript text was returned."}
                    </Text>
                  )}
                  {(transcriptionStatus === "QUEUED" || transcriptionStatus === "IN_PROGRESS") && (
                    <Text style={[s.body, { marginTop: 12 }]}>
                      Your conversation is being transcribed. Please wait...
                    </Text>
                  )}
                  {(transcriptionStatus === "FAILED" || transcriptionStatus === "ERROR") && (
                    <Text style={[s.note, { marginTop: 12 }]}>
                      {transcriptionError}
                    </Text>
                  )}
                  {transcriptionStatus === "COMPLETED" && (
                    <Pressable
                      disabled={isExtracting}
                      style={[
                        s.primaryButton,
                        {
                          marginTop: 16,
                          opacity: isExtracting ? 0.6 : 1,
                        },
                      ]}
                      onPress={handleExtractCommitments}
                    >
                      <Text style={s.primaryButtonText}>
                        {isExtracting
                          ? "Analysing conversation..."
                          : "Extract commitments"}
                      </Text>
                    </Pressable>
                  )}
                  {!!extractionError && (
                    <Text style={[s.note, { marginTop: 12 }]}>
                      {extractionError}
                    </Text>
                  )}
                  {extractedCommitments.length > 0 && (
                    <View style={{ marginTop: 18 }}>
                      <Text style={s.cardTitle}>
                        AI-extracted commitments
                      </Text>
                      {extractedCommitments.map((item, index) => (
                        <View
                          key={index}
                          style={[s.card, { marginTop: 12 }]}
                        >
                          <Text style={s.muted}>Task description</Text>
                          <TextInput
                            style={s.input}
                            value={editedCommitments[index]?.task ?? item.task}
                            onChangeText={(value) =>
                              setEditedCommitments((current) => ({
                                ...current,
                                [index]: {
                                  ...current[index],
                                  task: value,
                                },
                              }))
                            }
                          />
                          <Text style={[s.muted, { marginTop: 10 }]}>Promised by</Text>
                          <TextInput
                            style={s.input}
                            value={editedCommitments[index]?.promised_by ?? item.promised_by ?? ""}
                            placeholder="Who made the promise?"
                            onChangeText={(value) =>
                               setEditedCommitments((current) => ({
                                ...current,
                                [index]: {
                                  ...current[index],
                                  promised_by: value,
                                },
                              }))
                            }
                          />
                          <Text style={[s.muted, { marginTop: 10 }]}>Promised to</Text>
                          <TextInput
                            style={s.input}
                            value={editedCommitments[index]?.promised_to ?? item.promised_to ?? ""}
                            placeholder="Who receives the promise?"
                            onChangeText={(value) =>
                              setEditedCommitments((current) => ({
                                ...current,
                                [index]: {
                                  ...current[index],
                                  promised_to: value,
                                },
                              }))
                            }
                          />
                          <Text style={[s.muted, { marginTop: 10 }]}>Due date (YYYY-MM-DD)</Text>
                          <TextInput
                            style={s.input}
                            value={editedCommitments[index]?.due_date ?? item.due_date ?? ""}
                            placeholder="Leave empty if no deadline"
                            onChangeText={(value) =>
                              setEditedCommitments((current) => ({
                                ...current,
                                [index]: {
                                  ...current[index],
                                  due_date: value || null,
                                },
                              }))
                            }
                          />
                           <Text style={s.body}>
                            Confidence: {item.confidence}
                           </Text>
                           {!!item.evidence && (
                            <Text style={s.muted}>
                              Evidence: "{item.evidence}"
                            </Text>
                          )}
                          <Text style={[s.muted, { marginTop: 12 }]}>
                            Select the client:
                          </Text>
                          <TextInput
                            style={s.input}
                            placeholder="Enter client name"
                            value={selectedClients[index] ?? ""}
                            onChangeText={(value) =>
                              setSelectedClients((current) => ({
                                ...current,
                                [index]: value,
                              }))
                            }
                          />
                          <Pressable
                            style={[
                              s.primaryButton,
                              { marginTop: 12 },
                              !selectedClients[index]?.trim() && { opacity: 0.5 },
                            ]}
                            disabled={!selectedClients[index]?.trim()}
                            onPress={() =>
                              approveExtractedCommitment(item, selectedClients[index], index)
                            }
                          >
                            <Text style={s.primaryButtonText}>
                              Confirm and add
                            </Text>
                          </Pressable>
                        </View>
                      ))}
                    </View>
                  )}
                  {extractedCommitments.length === 0 &&
                    !isExtracting &&
                    !extractionError &&
                    transcriptionStatus === "COMPLETED" && (
                      <Text style={[s.muted, { marginTop: 12 }]}>
                        No commitments were extracted from this conversation.
                      </Text>
                    )}
                  </View>
                )}

              <Pressable
                style={s.card}
                onPress={() => setConsentConfirmed(!consentConfirmed)}
              >
                <Text style={s.cardTitle}>
                  {consentConfirmed ? "☑" : "☐"}  Consent confirmed
                </Text>
                <Text style={s.body}>
                  Confirm that everyone involved has agreed to recording.
                  You must obtain the required consent before starting.
                </Text>
              </Pressable>
            </View>
          </>
        );

      case "Reminders":
        return (
          <>
            <Text style={s.heading}>Your commitments</Text>
            <Text style={s.subtitle}>
              Keep track of every promise and follow through.
            </Text>

            <View style={s.stats}>
              <View style={s.statCard}>
                <Text style={s.statNumber}>
                  {commitments.length.toString().padStart(2, "0")}
                </Text>
                <Text style={s.muted}>Total</Text>
              </View>

              <View style={s.statCard}>
                <Text style={s.statNumber}>
                  {commitments.filter((c) => c.status === "pending").length
                    .toString().padStart(2, "0")}
                </Text>
                <Text style={s.muted}>Pending</Text>
              </View>

              <View style={s.statCard}>
                <Text style={s.statNumber}>
                  {commitments.filter((c) => c.status === "completed").length
                    .toString().padStart(2, "0")}
                </Text>
                <Text style={s.muted}>Completed</Text>
              </View>
            </View>
            <Text style={s.sectionTitle}>Add a commitment</Text>
            <View style={s.card}>
              <Text style={s.muted}>What was promised?</Text>
              <TextInput
                style={formStyles.input}
                placeholder="e.g. Send the project proposal"
                placeholderTextColor={C.muted}
                value={newTitle}
                onChangeText={setNewTitle}
              />
              <Text style={s.muted}>Client name</Text>
              <TextInput
                style={formStyles.input}
                placeholder="e.g. Aarav Thomas"
                placeholderTextColor={C.muted}
                value={newClient}
                onChangeText={setNewClient}
              />

              <Text style={s.muted}>Promised by</Text>
              <TextInput
                style={formStyles.input}
                placeholder="Who made the promise?"
                placeholderTextColor={C.muted}
                value={newPromisedBy}
                onChangeText={setNewPromisedBy}
              />

              <Text style={s.muted}>Promised to</Text>
              <TextInput
                style={formStyles.input}
                placeholder="Who received the promise?"
                placeholderTextColor={C.muted}
                value={newPromisedTo}
                onChangeText={setNewPromisedTo}
              />
              <Text style={s.muted}>Due date (YYYY-MM-DD)</Text>
              <TextInput
                style={formStyles.input}
                placeholder="e.g. 2026-11-12"
                placeholderTextColor={C.muted}
                value={newDueDate}
                onChangeText={setNewDueDate}
              />
              <Pressable
                 style={[
                  s.primaryButton,
                  { marginTop: 12, marginBottom: 0 },
                ]}
                onPress={addCommitment}
              >
                <Text style={s.primaryButtonText}>
                  + Add Commitment
                </Text>
              </Pressable>
            </View>

            <Text style={s.sectionTitle}>All commitments</Text>

            {commitments.length === 0 ? (
              <View style={s.card}>
                <Text style={s.muted}>
                  No commitments yet. Add your first commitment soon.
                </Text>
              </View>
              ) : (
                commitments.map((commitment) => (
                  <View key={commitment.id} style={s.card}>
                    <Text style={s.tag}>
                      {commitment.status === "pending"
                        ? "PENDING"
                        : "COMPLETED"}
                    </Text>
                    <Text
                      style={[
                        s.cardTitle,
                        commitment.status === "completed" && {
                          textDecorationLine: "line-through",
                          opacity: 0.6,
                        },
                      ]}
                    >
                      {commitment.title}
                    </Text>
                    <Text style={s.muted}>
                      Client: {commitment.client}
                    </Text>
                    <Text style={s.muted}>
                      Promised by: {commitment.promisedBy}
                    </Text>
                    <Text style={s.muted}>
                      Promised to: {commitment.promisedTo}
                    </Text>
                    <Text style={s.muted}>
                      Due date: {commitment.dueDate}
                    </Text>
                    <Pressable
                      style={[
                        s.primaryButton,
                        {
                          marginTop: 14,
                           marginBottom: 0,
                           padding: 12,
                           backgroundColor:
                            commitment.status === "pending"
                              ? C.teal
                              : C.navy,
                        },
                      ]}
                      onPress={() =>
                        toggleCommitmentStatus(commitment.id)
                      }
                    >
                      <Text style={s.primaryButtonText}>
                        {commitment.status === "pending"
                          ? "Mark as completed"
                          : "Mark as pending"}
                      </Text>
                    </Pressable>
                  </View>
                ))
              )}

              <Text style={s.note}>
                Changes are currently stored temporarily in app memory.
              </Text>
            </>
          );


      default:
        return (
          <>
            <Text style={s.eyebrow}>YOUR CONVERSATION ASSISTANT</Text>
            <Text style={s.heading}>
              Never lose track of a promise.
            </Text>
            <Text style={s.subtitle}>
              KeptWord helps you remember what was discussed, what was
              promised, and what needs to happen next.
            </Text>

            <Pressable
              style={s.primaryButton}
              onPress={() => setTab("Record")}
            >
              <Text style={s.primaryButtonText}>
                +  Record a conversation
              </Text>
            </Pressable>

            <Text style={s.sectionTitle}>Your workspace</Text>

            <View style={s.stats}>
              <View style={s.statCard}>
                <Text style={s.statNumber}>02</Text>
                <Text style={s.muted}>Clients</Text>
              </View>
              <View style={s.statCard}>
                <Text style={s.statNumber}>02</Text>
                <Text style={s.muted}>Reminders</Text>
              </View>
              <View style={s.statCard}>
                <Text style={s.statNumber}>00</Text>
                <Text style={s.muted}>Recordings</Text>
              </View>
            </View>

            <View style={s.sectionHeader}>
              <Text style={s.sectionTitle}>Upcoming actions</Text>
              <Pressable onPress={() => setTab("Reminders")}>
                <Text style={s.link}>View all</Text>
              </Pressable>
            </View>

            <View style={s.card}>
              <Text style={s.tag}>DUE TODAY</Text>
              <Text style={s.cardTitle}>Send the project proposal</Text>
              <Text style={s.muted}>Aarav Thomas</Text>
            </View>

            <View style={s.card}>
              <Text style={s.tag}>UPCOMING</Text>
              <Text style={s.cardTitle}>Confirm the meeting date</Text>
              <Text style={s.muted}>Maya Joseph</Text>
            </View>

            <Text style={s.note}>
              This dashboard currently uses sample data.
            </Text>
          </>
        );
    }
  }

  return (
    <SafeAreaProvider>
      <AuthGate>
        <SafeAreaView style={s.safe}>
          <StatusBar
            barStyle="dark-content"
            backgroundColor={C.bg}
          />

          <View style={s.header}>
            <View style={s.logo}>
              <Text style={s.logoText}>K</Text>
            </View>
            <View style={s.brand}>
              <Text style={s.brandName}>KeptWord</Text>
              <Text style={s.brandTagline}>Remember. Follow through.</Text>
            </View>
          </View>

          <ScrollView
            style={s.scroll}
            contentContainerStyle={s.content}
            showsVerticalScrollIndicator={false}
          >
            {renderScreen()}
          </ScrollView>

          <View style={s.nav}>
            {navItems.map((item) => (
              <Pressable
                key={item.name}
                onPress={() => setTab(item.name)}
                style={s.navItem}
              >
                <Text
                  style={[
                    s.navSymbol,
                    tab === item.name && s.navActive,
                  ]}
                >
                  {item.symbol}
                </Text>
                <Text
                  style={[
                    s.navText,
                    tab === item.name && s.navActive,
                  ]}
                >
                  {item.name}
                </Text>
                {tab === item.name && <View style={s.indicator} />}
              </Pressable>
            ))}
          </View>
        </SafeAreaView>
      </AuthGate>
    </SafeAreaProvider>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 14,
    backgroundColor: C.white,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  logo: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: C.teal,
    alignItems: "center",
    justifyContent: "center",
  },
  logoText: { color: C.white, fontSize: 24, fontWeight: "800" },
  brand: { marginLeft: 11, flex: 1 },
  brandName: { color: C.navy, fontSize: 20, fontWeight: "800" },
  brandTagline: { color: C.muted, fontSize: 11, marginTop: 2 },
  scroll: { flex: 1 },
  content: { padding: 20, paddingBottom: 30 },
  eyebrow: {
    color: C.teal,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.2,
    marginBottom: 10,
  },
  heading: {
    color: C.navy,
    fontSize: 27,
    lineHeight: 35,
    fontWeight: "800",
    marginBottom: 9,
  },
  subtitle: {
    color: C.muted,
    fontSize: 14,
    lineHeight: 22,
    marginBottom: 20,
  },
  primaryButton: {
    backgroundColor: C.teal,
    padding: 17,
    borderRadius: 14,
    alignItems: "center",
    marginBottom: 28,
  },
  primaryButtonText: { color: C.white, fontSize: 15, fontWeight: "700" },
  sectionTitle: {
    color: C.navy,
    fontSize: 17,
    fontWeight: "800",
    marginBottom: 13,
  },
  stats: { flexDirection: "row", gap: 10, marginBottom: 27 },
  statCard: {
    flex: 1,
    backgroundColor: C.white,
    borderColor: C.border,
    borderWidth: 1,
    borderRadius: 13,
    padding: 12,
  },
  statNumber: {
    fontSize: 24,
    fontWeight: "800",
    color: C.navy,
    marginBottom: 5,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  link: { color: C.teal, fontSize: 13, fontWeight: "700" },
  card: {
    backgroundColor: C.white,
    borderColor: C.border,
    borderWidth: 1,
    borderRadius: 15,
    padding: 16,
    marginBottom: 12,
  },
  cardTitle: {
    color: C.navy,
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 6,
  },
  muted: { color: C.muted, fontSize: 12, lineHeight: 19 },
  body: { color: C.muted, fontSize: 13, lineHeight: 23, marginTop: 8 },
  tag: {
    color: C.teal,
    backgroundColor: C.pale,
    fontSize: 10,
    fontWeight: "800",
    alignSelf: "flex-start",
    overflow: "hidden",
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 5,
    marginBottom: 9,
  },
  note: {
    color: C.muted,
    fontSize: 11,
    lineHeight: 18,
    marginTop: 8,
    marginBottom: 14,
  },
  recordCard: {
    backgroundColor: C.white,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 18,
    padding: 25,
    alignItems: "center",
    marginBottom: 16,
  },
  micCircle: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: C.pale,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  input: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: 10,
    padding: 12,
    marginTop: 8,
    color: "#111827",
    fontSize: 15,
  },
  micSymbol: { color: C.teal, fontSize: 32 },
  nav: {
    flexDirection: "row",
    backgroundColor: C.white,
    borderTopWidth: 1,
    borderTopColor: C.border,
    paddingTop: 10,
    paddingBottom: 8,
  },
  navItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 48,
    gap: 3,
  },
  navSymbol: { color: C.muted, fontSize: 21 },
  navText: { color: C.muted, fontSize: 10 },
  navActive: { color: C.teal, fontWeight: "800" },
  indicator: {
    position: "absolute",
    top: -10,
    width: 25,
    height: 3,
    borderRadius: 2,
    backgroundColor: C.teal,
  },
});

const formStyles = StyleSheet.create({
  input: {
    backgroundColor: C.bg,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 14,
    color: C.navy,
    marginTop: 7,
    marginBottom: 15,
  },
});