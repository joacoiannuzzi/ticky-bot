import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Preview,
  Section,
  Text,
} from "@react-email/components";

interface EmailVerificationProps {
  readonly name: string;
  readonly url: string;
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

const button = {
  backgroundColor: "#171717",
  borderRadius: "6px",
  color: "#ffffff",
  fontSize: "16px",
  fontWeight: "600" as const,
  textDecoration: "none",
  textAlign: "center" as const,
  display: "block",
  padding: "12px 24px",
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

export const EmailVerification = ({
  name,
  url,
}: EmailVerificationProps): React.ReactElement => (
  <Html>
    <Head />
    <Preview>Verify your email address for Ticky Bot</Preview>
    <Body style={main}>
      <Container style={container}>
        <Heading style={heading}>Verify your email</Heading>
        <Text style={text}>Hi {name},</Text>
        <Text style={text}>
          Thanks for signing up. Please verify your email address by clicking
          the button below.
        </Text>
        <Section style={{ textAlign: "center" as const, margin: "32px 0" }}>
          <Button href={url} style={button}>
            Verify Email Address
          </Button>
        </Section>
        <Hr style={hr} />
        <Text style={footer}>
          If you did not create an account, you can safely ignore this email.
        </Text>
      </Container>
    </Body>
  </Html>
);
