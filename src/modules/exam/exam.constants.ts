export const EXAM_SUBJECTS = [
  "Model Test",
  "Bangla Grammar",
  "Bangla Literature",
  "English Grammar",
  "English Literature",
  "Math : Arithmetics",
  "Math : Algebra",
  "Math : Geometry",
  "Mental Ability",
  "Geography, Environment and Disaster Management",
  "GK : Bangladesh",
  "GK : International",
  "Science",
  "ICT",
  "Ethics, Values and Good Governance",
] as const;

export type ExamSubject = (typeof EXAM_SUBJECTS)[number];

export const DEFAULT_EXAM_SUBJECT: ExamSubject = "Model Test";

export const SUBJECTIVE_EXAM_SUBJECTS = EXAM_SUBJECTS.filter(
  (subject) => subject !== DEFAULT_EXAM_SUBJECT
);
