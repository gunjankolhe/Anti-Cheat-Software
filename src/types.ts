export type QuizStatus = 'draft' | 'live' | 'ended';
export type AttemptStatus = 'in_progress' | 'submitted' | 'locked';

export type UserRole = 'super_admin' | 'instructor';

export interface AuthUser {
  id: number;
  username: string;
  display_name: string;
  role: UserRole;
  is_active: number;
  created_at: string;
  quiz_count?: number;
  student_count?: number;
}

export interface Quiz {
  id: number;
  title: string;
  description: string;
  join_code: string;
  time_limit_minutes: number;
  max_violations: number;
  shuffle_questions: number;
  shuffle_options: number;
  per_question_seconds?: number;
  disable_backtracking?: number;
  camera_proctoring?: number;
  owner_id?: number;
  owner_name?: string;
  owner_username?: string;
  status: QuizStatus;
  created_at: string;
  question_count?: number;
  attempt_count?: number;
  violation_count?: number;
}

export interface Question {
  id: number;
  prompt: string;
  options: string[];
  points: number;
  correct_index?: number;
  explanation?: string;
  selected_index?: number | null;
  is_correct?: boolean;
  response_seconds?: number;
}

export interface ViolationLog {
  id: number;
  attempt_id: number;
  quiz_id: number;
  student_name: string;
  student_id: string;
  event_type: string;
  severity: string;
  details: string;
  snapshot_data?: string;
  weight?: number;
  created_at: string;
}

export interface AttemptInfo {
  id: number;
  student_name: string;
  student_id: string;
  division: string;
  batch: string;
  roll_no: string;
  avatar_data: string;
  status: AttemptStatus;
  score: number | null;
  max_score: number;
  violation_count: number;
  current_question_index: number;
  remaining_seconds: number;
  answered_count?: number;
  total_questions?: number;
  is_online?: boolean;
  elapsed_seconds?: number;
  risk_score?: number;
  risk_tier?: 'Clean' | 'Low Risk' | 'Moderate Risk' | 'High Risk';
  violation_timeline?: ViolationLog[];
}

export interface ReportCardData {
  generated_at: string;
  total_questions: number;
  answered_count: number;
  correct_count: number;
  wrong_count: number;
  unanswered_count: number;
  score: number;
  max_score: number;
  accuracy_pct: number;
  elapsed_seconds: number;
  avg_seconds_per_question: number;
  questions_per_minute: number;
  fastest_question_seconds: number;
  slowest_question_seconds: number;
  class_avg_score: number;
  class_avg_accuracy: number;
  rank: number;
  total_students: number;
  risk_score: number;
  risk_tier: 'Clean' | 'Low Risk' | 'Moderate Risk' | 'High Risk';
  violation_count: number;
  violations: ViolationLog[];
}

export interface StudentAttemptPayload {
  session_token: string;
  results_released?: boolean;
  report_card?: ReportCardData | null;
  attempt: AttemptInfo;
  quiz: Quiz;
  questions: Question[];
}

export interface StudentStatRef {
  student_name: string;
  student_id: string;
  division: string;
  batch: string;
  roll_no: string;
}

export interface QuestionStat {
  id: number;
  prompt: string;
  points: number;
  total_answers: number;
  correct_answers: number;
  wrong_answers: number;
  avg_answer_seconds?: number;
  difficulty?: 'Easy' | 'Medium' | 'Hard' | 'No Data';
  correct_students: StudentStatRef[];
  wrong_students: StudentStatRef[];
}

export interface MonitorData {
  quiz: Quiz;
  total_questions: number;
  class_risk_score?: number;
  violation_rate?: number;
  risk_weights?: Record<string, number>;
  attempts: AttemptInfo[];
  violations: ViolationLog[];
  question_stats: QuestionStat[];
}

export interface ToastMessage {
  id: number;
  text: string;
  type: 'info' | 'success' | 'error';
}
