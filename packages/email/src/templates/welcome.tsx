import {
  Body,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Preview,
  Text,
} from "@react-email/components";

interface WelcomeProps {
  readonly name: string;
}

const main = {
  backgroundColor: "#f6f9fc",
  fontFamily:
    "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Ubuntu, sans-serif",
};

const container = {
  backgroundColor: "#ffffff",
  margin: "0 auto",
  padding: "40px 20px",
  borderRadius: "8px",
  maxWidth: "560px",
};

const heading = {
  fontSize: "24px",
  fontWeight: "600" as const,
  color: "#1a1a1a",
  margin: "0 0 16px",
};

const text = {
  fontSize: "16px",
  lineHeight: "26px",
  color: "#4a4a4a",
  margin: "0 0 16px",
};

const hr = {
  borderColor: "#e6e6e6",
  margin: "24px 0",
};

const footer = {
  fontSize: "13px",
  lineHeight: "20px",
  color: "#8c8c8c",
};

export const Welcome = ({ name }: WelcomeProps): React.ReactElement => (
  <Html>
    <Head />
    <Preview>Welcome to Ticky Bot</Preview>
    <Body style={main}>
      <Container style={container}>
        <Heading style={heading}>Welcome to Ticky Bot</Heading>
        <Text style={text}>Hi {name},</Text>
        <Text style={text}>
          Thanks for signing up! Your account has been created and you're ready
          to get started.
        </Text>
        <Text style={text}>
          Ticky Bot helps you create and manage tickets directly from Slack,
          powered by AI. Connect your integrations to start creating tickets
          effortlessly.
        </Text>
        <Hr style={hr} />
        <Text style={footer}>
          You're receiving this email because you signed up for Ticky Bot.
        </Text>
      </Container>
    </Body>
  </Html>
);
