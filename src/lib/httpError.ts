/** An error whose message is safe to show to the person making the request. */
export class HttpError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}
