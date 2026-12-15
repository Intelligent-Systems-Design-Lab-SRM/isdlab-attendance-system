type BrevoAttachment = {
  name: string;
  content: string;
};

type BrevoEmail = {
  to: Array<{ email: string; name?: string }>;
  subject: string;
  htmlContent: string;
  textContent: string;
  attachment?: BrevoAttachment[];
};

export async function sendBrevoEmail(email: BrevoEmail): Promise<void> {
  const apiKey = process.env.BREVO_API_KEY;
  const senderEmail = process.env.BREVO_SENDER_EMAIL;

  if (!apiKey || !senderEmail) {
    throw new Error("Email is not configured. Set BREVO_API_KEY and BREVO_SENDER_EMAIL.");
  }

  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      accept: "application/json",
      "api-key": apiKey,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      sender: {
        name: process.env.BREVO_SENDER_NAME || "Attendance | ISD Lab SRMIST",
        email: senderEmail,
      },
      ...email,
    }),
  });

  if (!response.ok) {
    const details = await response.text();
    throw new Error(`Brevo rejected the email (${response.status}): ${details}`);
  }
}
