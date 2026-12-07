
import { getTokens } from "./authConfig";

const API_BASE_URL =
  "https://yigp0vth3g.execute-api.ap-south-1.amazonaws.com";

type UploadUrlResponse = {
  recordingId: string;
  uploadUrl: string;
  objectKey: string;
  expiresIn: number;
};

export async function requestUploadUrl(
  contentType: string = "audio/m4a"
): Promise<UploadUrlResponse> {
  // Retrieve the saved Cognito tokens securely.
  const tokens = await getTokens();

  if (!tokens?.accessToken) {
    throw new Error("Please sign in before uploading.");
  }

  // Avoid sending an expired access token.
  if (tokens.expiresAt <= Date.now()) {
    throw new Error("Your session has expired. Please sign in again.");
  }

  const response = await fetch(
    `${API_BASE_URL}/upload-url`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokens.accessToken}`,
      },
      body: JSON.stringify({ contentType }),
    }
  );

  if (!response.ok) {
    if (response.status === 401) {
      throw new Error(
        "AWS rejected your session. Please sign in again."
      );
    }

    throw new Error(
      `AWS upload request failed with status ${response.status}.`
    );
  }

  const data = (await response.json()) as UploadUrlResponse;

  if (!data.uploadUrl || !data.recordingId || !data.objectKey) {
    throw new Error("AWS returned an incomplete upload response.");
  }

  return data;
}
type TranscriptionResponse = {
  message: string;
  recordingId: string;
  jobName: string;
  status: string;
};
export async function requestTranscription(
  recordingId: string
): Promise<TranscriptionResponse> {
  const tokens = await getTokens();
  if (!tokens?.accessToken) {
    throw new Error("Please sign in before transcribing.");
  }
  if (tokens.expiresAt <= Date.now()) {
    throw new Error("Your session has expired. Please sign in again.");
  }
  const response = await fetch(`${API_BASE_URL}/transcribe`, {
    method: "POST",
    headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokens.accessToken}`,
    },
    body: JSON.stringify({ recordingId }),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(
        data.error || `Transcription request failed (${response.status}).`
    );
  }
  return data as TranscriptionResponse;
}

type TranscriptionStatusResponse = {
  recordingId: string;
  jobName: string;
  status: "QUEUED" | "IN_PROGRESS" | "COMPLETED" | "FAILED";
  transcript?: string;
  error?: string;
};

export async function getTranscriptionStatus(
  recordingId: string
): Promise<TranscriptionStatusResponse> {
  const tokens = await getTokens();

  if (!tokens?.accessToken) {
    throw new Error("Please sign in before checking transcription.");
  }

  if (tokens.expiresAt <= Date.now()) {
    throw new Error("Your session has expired. Please sign in again.");
  }

  const response = await fetch(
    `${API_BASE_URL}/transcription/${encodeURIComponent(recordingId)}`,
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${tokens.accessToken}`,
      },
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.error || `Could not retrieve transcription (${response.status}).`
    );
  }

  return data as TranscriptionStatusResponse;
}

export type ExtractedCommitment = {
  task: string;
  promised_by: string | null;
  promised_to: string | null;
  due_date_text: string | null;
  due_date: string | null;
  evidence: string | null;
  confidence: "high" | "medium" | "low";
};

type CommitmentExtractionResponse = {
  recordingId: string;
  commitments: ExtractedCommitment[];
};

export async function extractCommitments(
  recordingId: string,
  recordingStartedAt: string | null
): Promise<CommitmentExtractionResponse> {
  const tokens = await getTokens();

  if (!tokens?.accessToken) {
    throw new Error("Please sign in before extracting commitments.");
  }

  if (tokens.expiresAt <= Date.now()) {
    throw new Error("Your session has expired. Please sign in again.");
  }

  const response = await fetch(
    `${API_BASE_URL}/extract-commitments`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokens.accessToken}`,
      },
      body: JSON.stringify({ recordingId, recordingStartedAt }),
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.error ||
      `Commitment extraction failed (${response.status}).`
    );
  }

  return data as CommitmentExtractionResponse;
}
