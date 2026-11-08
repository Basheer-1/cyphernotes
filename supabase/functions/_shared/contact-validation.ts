export const contactTopics = {
  question: "General question",
  correction: "Report an issue or correction",
  contribution: "Contribute notes",
  copyright: "Copyright or takedown request",
  privacy: "Privacy or deletion request",
  other: "Other",
} as const;
export type ContactTopic = keyof typeof contactTopics;
export type ContactState = { error?: string; success?: boolean };
export function readContact(form: FormData) {
  const read = (key: string) => {
    const value = form.get(key);
    return typeof value === "string" ? value.trim() : "";
  };
  const name = read("name"),
    email = read("email").toLowerCase(),
    topic = read("topic"),
    message = read("message");
  if (
    !name ||
    name.length > 80 ||
    /[\x00-\x1f\x7f]/.test(name) ||
    email.length > 254 ||
    /[\x00-\x1f\x7f]/.test(email) ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    !Object.hasOwn(contactTopics, topic) ||
    message.length < 10 ||
    message.length > 4000 ||
    /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(message)
  )
    return null;
  return { name, email, topic: topic as ContactTopic, message };
}
