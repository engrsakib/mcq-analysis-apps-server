import "dotenv/config";
import mongoose from "mongoose";
import { envConfig } from "@/config/index";
import { AdminModel } from "@/modules/admin/admin.model";
import { ADMIN_ENUMS } from "@/modules/admin/admin.interface";
import { ADMIN_ROLES } from "@/constants/roles";
import { BcryptInstance } from "@/lib/bcrypt";
import { getPermissionsForRole } from "@/modules/permission/role-permissions";
import { PermissionModel } from "@/modules/permission/permission.mode";

const phoneNumber = process.env.SEED_ADMIN_PHONE || "01992547202";
const password = process.env.SEED_ADMIN_PASSWORD || "1qazxsw2";
const name = process.env.SEED_ADMIN_NAME || "System Administrator";

async function seedAdmin() {
  if (!envConfig.database.mongodb_url) {
    throw new Error("MONGODB_URL is required to seed an admin");
  }

  await mongoose.connect(envConfig.database.mongodb_url, {
    serverSelectionTimeoutMS: 10000,
  });

  const passwordHash = await BcryptInstance.hash(password);
  const admin = await AdminModel.findOne({ phone_number: phoneNumber });

  if (admin) {
    admin.name = name;
    admin.password = passwordHash;
    admin.role = ADMIN_ROLES.FOUNDER;
    admin.status = ADMIN_ENUMS.ACTIVE;
    admin.is_Deleted = false;
    await admin.save();
  } else {
    await AdminModel.create({
      name,
      phone_number: phoneNumber,
      password: passwordHash,
      role: ADMIN_ROLES.FOUNDER,
      status: ADMIN_ENUMS.ACTIVE,
      is_Deleted: false,
      image: "",
    });
  }

  const seededAdmin = await AdminModel.findOne({ phone_number: phoneNumber });
  if (!seededAdmin) {
    throw new Error("Admin was not created");
  }

  const permissions = getPermissionsForRole(ADMIN_ROLES.FOUNDER);
  if (seededAdmin.permissions) {
    await PermissionModel.findByIdAndUpdate(seededAdmin.permissions, {
      key: permissions,
      note: "Permissions seeded by seed:admin",
      isActive: true,
    });
  } else {
    const permission = await PermissionModel.create({
      user: seededAdmin._id,
      key: permissions,
      note: "Permissions seeded by seed:admin",
      createdBy: seededAdmin._id,
      isActive: true,
    });

    await AdminModel.findByIdAndUpdate(seededAdmin._id, {
      permissions: permission._id,
    });
  }

  console.log(
    `Admin seed completed: ${phoneNumber} (${ADMIN_ROLES.FOUNDER}, active, all permissions)`
  );
  console.log(`Admin user ID: ${seededAdmin._id.toString()}`);
  console.log(`Admin phone: ${phoneNumber}`);
  console.log(`Admin password: ${password}`);
}

seedAdmin()
  .catch((error) => {
    console.error("Admin seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
