/** Erreur dont le message peut être renvoyé au navigateur. */
export class HttpError extends Error {
    status: number;

    constructor(status: number, message: string) {
        super(message);
        this.status = status;
    }
}
