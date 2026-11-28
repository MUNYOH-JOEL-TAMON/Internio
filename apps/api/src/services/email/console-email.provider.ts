import type { EmailMessage, IEmailProvider } from './email.types.js';

export class ConsoleEmailProvider implements IEmailProvider {
  async send(message: EmailMessage): Promise<void> {
    if (process.env.NODE_ENV !== 'test') {
      console.info(
        `[EmailOutbox:Console] To=${message.to} | Subject="${message.subject}"\n${message.text}`,
      );
    }
  }
}
