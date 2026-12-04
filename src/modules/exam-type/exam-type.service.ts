import ApiError from "@/middlewares/error";
import { HttpStatusCode } from "@/lib/httpStatus";
import { SlugifyService } from "@/lib/slugify";
import { IExamType } from "./exam-type.interface";
import { ExamTypeModel } from "./exam-type.model";

export const DEFAULT_EXAM_TYPES = [
  "শিক্ষক নিবন্ধন",
  "প্রাইমারি শিক্ষক নিয়োগ",
  "বিসিএস প্রিলিমিনারি",
  "১১তম-২০তম গ্রেড",
] as const;

async function uniqueSlug(name: string, excludeId?: string) {
  const base = SlugifyService.generateSlug(name) || `exam-type-${Date.now()}`;
  let slug = base;
  let suffix = 2;

  while (
    await ExamTypeModel.exists({
      slug,
      ...(excludeId ? { _id: { $ne: excludeId } } : {}),
    })
  ) {
    slug = `${base}-${suffix++}`;
  }

  return slug;
}

class ExamTypeServiceClass {
  async ensureDefaults() {
    for (let index = 0; index < DEFAULT_EXAM_TYPES.length; index += 1) {
      const name = DEFAULT_EXAM_TYPES[index];
      const slug = SlugifyService.generateSlug(name);
      await ExamTypeModel.updateOne(
        { $or: [{ name }, { slug }] },
        {
          $setOnInsert: {
            name,
            slug: await uniqueSlug(name),
            sort_order: index,
            is_active: true,
          },
        },
        { upsert: true }
      );
    }
  }

  async list(includeInactive = false) {
    await this.ensureDefaults();
    return ExamTypeModel.find(includeInactive ? {} : { is_active: true }).sort({
      sort_order: 1,
      name: 1,
    });
  }

  async create(
    payload: Pick<IExamType, "name"> & { sort_order?: number },
    adminId: string
  ) {
    await this.ensureDefaults();
    const name = payload.name.trim();
    if (await ExamTypeModel.exists({ name })) {
      throw new ApiError(HttpStatusCode.CONFLICT, "Exam type already exists");
    }

    return ExamTypeModel.create({
      name,
      slug: await uniqueSlug(name),
      sort_order: payload.sort_order ?? 0,
      createdBy: adminId,
      is_active: true,
    });
  }

  async update(id: string, payload: Partial<IExamType>) {
    const current = await ExamTypeModel.findById(id);
    if (!current) {
      throw new ApiError(HttpStatusCode.NOT_FOUND, "Exam type not found");
    }

    if (payload.name && payload.name.trim() !== current.name) {
      const duplicate = await ExamTypeModel.exists({
        name: payload.name.trim(),
        _id: { $ne: id },
      });
      if (duplicate) {
        throw new ApiError(HttpStatusCode.CONFLICT, "Exam type already exists");
      }
      current.name = payload.name.trim();
      current.slug = await uniqueSlug(current.name, id);
    }
    if (payload.sort_order !== undefined)
      current.sort_order = payload.sort_order;
    if (payload.is_active !== undefined) current.is_active = payload.is_active;
    return current.save();
  }

  async remove(id: string) {
    const type = await ExamTypeModel.findById(id);
    if (!type) {
      throw new ApiError(HttpStatusCode.NOT_FOUND, "Exam type not found");
    }
    type.is_active = false;
    return type.save();
  }
}

export const ExamTypeService = new ExamTypeServiceClass();
