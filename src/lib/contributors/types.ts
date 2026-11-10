export type Contributor = {
  id: string;
  name: string;
  avatar_version: string | null;
  notes: number;
  departments?: string[];
  rank?: number;
};
export type DepartmentLeaders = {
  id: string;
  name: string;
  leaders: Contributor[];
};
export type Application = {
  id: string;
  user_id?: string;
  student_name?: string;
  student_id?: string;
  verified_email?: string;
  department?: string;
  phone?: string;
  reason: string;
  status: string;
  decision_reason: string;
  created_at: string;
  updated_at: string;
};
export type ContributorEvent = {
  action: string;
  reason: string;
  created_at: string;
};
