import { Types } from "mongoose";

export interface IExamType {
  name: string;
  slug: string;
  is_active: boolean;
  sort_order: number;
  createdBy?: Types.ObjectId;
}
