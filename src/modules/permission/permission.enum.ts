export enum PermissionEnum {
  CREATE_STUDENT = "create_student",
  VIEW_STUDENT = "view_student",
  UPDATE_STUDENT = "update_student",
  DELETE_STUDENT = "delete_student",

  CREATE_EXAM = "create_exam",
  VIEW_EXAM = "view_exam",
  UPDATE_EXAM = "update_exam",
  DELETE_EXAM = "delete_exam",
  CREATE_EXAM_TYPE = "create_exam_type",
  VIEW_EXAM_TYPE = "view_exam_type",
  UPDATE_EXAM_TYPE = "update_exam_type",
  DELETE_EXAM_TYPE = "delete_exam_type",

  CREATE_QUESTION = "create_question",
  VIEW_QUESTION = "view_question",
  UPDATE_QUESTION = "update_question",
  DELETE_QUESTION = "delete_question",

  CREATE_BOOK = "create_book",
  VIEW_BOOK = "view_book",
  UPDATE_BOOK = "update_book",
  DELETE_BOOK = "delete_book",

  CREATE_GUIDELINE = "create_guideline",
  VIEW_GUIDELINE = "view_guideline",
  UPDATE_GUIDELINE = "update_guideline",
  DELETE_GUIDELINE = "delete_guideline",

  CREATE_ANNOUNCEMENT = "create_announcement",
  VIEW_ANNOUNCEMENT = "view_announcement",
  UPDATE_ANNOUNCEMENT = "update_announcement",
  DELETE_ANNOUNCEMENT = "delete_announcement",

  CHECK_RESULT = "check_result",

  CREATE_STAFF = "create_staff",
  VIEW_STAFF = "view_staff",
  UPDATE_STAFF = "update_staff",
  DELETE_STAFF = "delete_staff",

  MANAGE_PERMISSIONS = "manage_permissions",

  VIEW_SMS = "view_sms",
  SEND_SMS = "send_sms",

  VIEW_ACTIVITY = "view_activity",

  CREATE_STUDY_ROOM = "create_study_room",
  VIEW_STUDY_ROOM = "view_study_room",
  UPDATE_STUDY_ROOM = "update_study_room",
  DELETE_STUDY_ROOM = "delete_study_room",
  MANAGE_STUDY_ROOM = "manage_study_room",
}

export enum PermissionGroup {
  ORDER = "Order",
  PRODUCT = "Product",
  USER = "User",
  REPORT = "Report",
  PAYMENT = "Payment",
  ADMIN = "Admin",
}
