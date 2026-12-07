# KeptWord

**Never lose a promise made during a conversation.**

KeptWord is an AI-powered Android productivity app designed to help users keep track of important commitments made during client conversations.

Conversations often contain promises, follow-ups, and action items that can be easy to forget. KeptWord aims to make these commitments easier to capture, understand, and organize.

## What KeptWord Does

- **Record conversations:** Capture audio from a conversation, with the participants' consent.
- **Speech-to-text:** Convert recorded audio into a readable transcript.
- **AI-powered commitment extraction:** Use AI to identify potential promises, responsibilities, and follow-up actions from the transcript.
- **Review and confirm:** Allow users to review and edit extracted commitments before confirming them.
- **Commitment ledger:** Organize confirmed commitments in a central place for easier reference.

## How It Works

1. The user records a conversation in the app.
2. The audio is uploaded securely to Amazon S3.
3. Amazon Transcribe converts the audio into text.
4. Amazon Bedrock processes the transcript and identifies potential commitments.
5. The user reviews and confirms the extracted commitments.
6. Confirmed commitments are displayed in the app's commitment ledger.

KeptWord uses a human-in-the-loop approach: AI assists with identifying commitments, while the user remains responsible for reviewing and confirming them.

## Technology Stack

### Mobile App
- React Native
- Expo
- TypeScript

### Authentication and Backend
- Amazon Cognito
- Amazon API Gateway
- AWS Lambda
- Amazon S3

### AI and Speech Processing
- Amazon Transcribe
- Amazon Bedrock (Nova Micro)

## Project Status

KeptWord is currently under development.

The project is being built as a practical exploration of mobile app development, cloud integration, and AI-assisted productivity workflows.

Some features, including persistent commitment storage and automated reminders, are planned for future improvements.

## Future Improvements

- Persistent storage for confirmed commitments
- Smart reminders and notifications
- Improved AI extraction accuracy
- Enhanced client and conversation management
- Linking commitments to relevant transcript sections or timestamps

## Privacy and Consent

Conversation recording should only take place with the appropriate consent of participants.

Audio and transcript data are processed through AWS services as part of the app's workflow. Privacy, secure storage, and responsible handling of conversation data are important considerations as the project evolves.

## License

This project is licensed under the MIT License. See the `LICENSE` file for details.
