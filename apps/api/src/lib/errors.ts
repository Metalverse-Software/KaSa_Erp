export class HttpError extends Error {
  constructor(public statusCode: number, message: string) {
    super(message);
  }
}
export const notFound = (what = "Kayıt") => new HttpError(404, `${what} bulunamadı`);
export const badRequest = (msg: string) => new HttpError(400, msg);
