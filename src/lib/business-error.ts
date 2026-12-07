import { AuthError } from "./auth-contract";
export class BusinessError extends AuthError {
  constructor(
    status: number,
    code: string,
    message: string,
    public field?: string,
  ) {
    super(status, code, message);
  }
}
