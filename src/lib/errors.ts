/** An error whose message is safe to show to the visitor. */
export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}
