
import * as FileSystem from "expo-file-system/legacy";
import { requestUploadUrl } from "./awsApi";

type UploadResult = {
  recordingId: string;
  objectKey: string;
};

export async function uploadAudio(
  localUri: string
): Promise<UploadResult> {
  if (!localUri) {
    throw new Error("No recording file was provided.");
  }

  // 1. Request an authenticated upload URL from API Gateway.
  const uploadDetails = await requestUploadUrl("audio/m4a");
  console.log("Fresh upload URL received:", {
    recordingId: uploadDetails.recordingId,
    expiresIn: uploadDetails.expiresIn,
    generatedAt: new Date().toISOString(),
});

  // 2. Confirm the local recording exists.
  const fileInfo = await FileSystem.getInfoAsync(localUri);

  if (!fileInfo.exists) {
    throw new Error("The recording file does not exist on this device.");
  }

  // 3. Upload the binary audio file directly to S3.
  const response = await FileSystem.uploadAsync(
    uploadDetails.uploadUrl,
    localUri,
    {
      httpMethod: "PUT",
      uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
      headers: {
        "Content-Type": "audio/m4a",
      },
    }
  );

  if (response.status !== 200) {
    console.error("S3 upload response:", response.body);
    throw new Error(
      `S3 upload failed (${response.status}): ${response.body}`
    );
  }

  // 4. Return identifiers, never the presigned URL.
  return {
    recordingId: uploadDetails.recordingId,
    objectKey: uploadDetails.objectKey,
  };
}
