import { JwtPayload } from "jsonwebtoken";

declare module "ioredis-mock" {
  const Redis: any;
  export default Redis;
}

declare global {
  namespace Express {
    interface Request {
      user: JwtPayload | null | any;
      file: Express.Multer.File | undefined;
      files: Express.Multer.File[] | undefined;
    }
  }
}
