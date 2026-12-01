export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: 'TUTOR' | 'STUDENT';
  tutorProfileId: string | null;
  studentProfileId: string | null;
}

export type WeekdayKey = '0' | '1' | '2' | '3' | '4' | '5' | '6';

export interface WeeklyDayConfig {
  enabled: boolean;
  start: number;
  end: number;
}

export type WeeklySchedule = Record<WeekdayKey, WeeklyDayConfig>;

export interface BlockedSlot {
  id: string;
  date: string;
  allDay: boolean;
  startHour: number;
  endHour: number;
  reason?: string;
}

export interface TutorSummary {
  id: string;
  fullName: string;
  bio: string;
  experienceYears: number;
  subjects: string[];
  hourlyRate: number;
  rating: number;
  workStartHour: number;
  workEndHour: number;
  allowOffScheduleRequests?: boolean;
  paymentBank?: string;
}

export interface TutorSettings {
  id: string;
  bio: string;
  subjects: string[];
  hourlyRate: number;
  maxDailyLessons: number;
  allowOffScheduleRequests: boolean;
  requestLeadHours: number;
  paymentPhone: string;
  paymentBank: string;
  weeklySchedule: WeeklySchedule;
  blockedSlots: BlockedSlot[];
}

export interface ScoredSlot {
  hour: number;
  timeLabel: string;
  score: number;
  isAvailable: boolean;
  isRecommended: boolean;
  breakdown: {
    compactness: number;
    peak: number;
    gapPenalty: number;
    overloadPenalty: number;
  };
  reasons: string[];
}

export interface ScoringWeights {
  compactness: number;
  peak: number;
  gapPenalty: number;
  overloadPenalty: number;
}

export interface ForecastPoint {
  weekLabel: string;
  actualRevenue: number | null;
  olsTrend: number;
  emaValue: number;
  isForecast: boolean;
}

export interface DashboardAnalytics {
  kpis: {
    totalRevenue: number;
    confirmedPaidTotal: number;
    unpaidCartTotal: number;
    reportedPaymentsTotal: number;
    pendingPaymentsTotal: number;
    activeStudents: number;
    completedLessons: number;
    upcomingLessons: number;
    pendingRequestsCount: number;
    hourlyRate: number;
    alertsCount: number;
    pendingHomeworksCount: number;
  };
  pendingRequests: {
    id: string;
    studentId: string;
    studentName: string;
    subject: string;
    topicTitle: string;
    startTime: string;
    durationMin: number;
    price: number;
    isOffSchedule: boolean;
    requestExpiresAt: string | null;
    studentComment: string | null;
  }[];
  reportedPayments: {
    id: string;
    studentId: string;
    studentName: string;
    amount: number;
    lessonsCount: number;
    comment: string | null;
    paidAt: string;
    lessons: {
      id: string;
      topicTitle: string;
      startTime: string;
      durationMin: number;
      price: number;
    }[];
  }[];
  unpaidByStudent: {
    studentId: string;
    studentName: string;
    totalAmount: number;
    lessonsCount: number;
    lessons: { id: string; topicTitle: string; startTime: string; price: number }[];
  }[];
  upcomingLessons: {
    id: string;
    studentId: string;
    studentName: string;
    subject: string;
    topicTitle: string;
    startTime: string;
    durationMin: number;
    price: number;
  }[];
  pendingHomeworks: {
    id: string;
    studentId: string;
    studentName: string;
    title: string;
    description: string;
    submissionNote?: string | null;
    dueDate: string;
    subject: string;
    topicTitle: string;
  }[];
  forecast: {
    regression: { slope: number; intercept: number; rSquared: number };
    alpha: number;
    projected4WeeksTotal: number;
    points: ForecastPoint[];
  };
  alertTopics: {
    studentId: string;
    studentName: string;
    topicName: string;
    retentionPercent: number;
  }[];
}

export interface StudentSummary {
  id: string;
  fullName: string;
  email: string;
  grade: string;
  goal: string;
  retentionThreshold: number;
  lessonsCompleted: number;
  avgScore: number;
  needsReviewCount: number;
  unpaidCount: number;
  unpaidAmount: number;
  reportedAmount: number;
  pendingPayments: number;
}

export interface TopicEvaluation {
  id: string;
  topicName: string;
  subject: string;
  stabilityDays: number;
  lastReviewedAt: string;
  masteryScore: number;
  daysSinceReview: number;
  currentRetention: number;
  retentionPercent: number;
  needsReview: boolean;
  daysUntilThreshold: number;
}

export interface ForgettingCurvePoint {
  day: number;
  dayLabel: string;
  retentionPct: number;
  thresholdPct: number;
}

export type LessonStatus = 'REQUESTED' | 'SCHEDULED' | 'COMPLETED' | 'CANCELLED' | 'REJECTED' | 'EXPIRED';
export type BillingStatus = 'NOT_REQUIRED' | 'UNPAID' | 'PAYMENT_REPORTED' | 'PAID';

export interface StudentDetail {
  id: string;
  fullName: string;
  email: string;
  grade: string;
  goal: string;
  retentionThreshold: number;
  lessons: {
    id: string;
    subject: string;
    topicTitle: string;
    startTime: string;
    durationMin: number;
    status: LessonStatus;
    billingStatus: BillingStatus;
    score: number | null;
    notes?: string | null;
    price: number;
  }[];
  homeworks: {
    id: string;
    title: string;
    description: string;
    submissionNote?: string | null;
    status: string;
    grade: number | null;
    dueDate: string;
  }[];
  topics: TopicEvaluation[];
  focusTopicId: string | null;
  forgettingCurve: ForgettingCurvePoint[];
}

export interface LessonItem {
  id: string;
  tutorId: string;
  subject: string;
  topicTitle: string;
  startTime: string;
  durationMin: number;
  price: number;
  status: LessonStatus;
  isOffSchedule: boolean;
  requestExpiresAt: string | null;
  studentComment: string | null;
  tutorResponse: string | null;
  billingStatus: BillingStatus;
  paymentId: string | null;
  score: number | null;
  notes: string | null;
  studentId: string;
  studentName: string;
  tutorName: string;
}

export interface PaymentCartGroup {
  tutorId: string;
  tutorName: string;
  paymentPhone: string;
  paymentBank: string;
  unpaidLessons: {
    id: string;
    subject: string;
    topicTitle: string;
    startTime: string;
    durationMin: number;
    price: number;
  }[];
  reportedLessonsCount: number;
  reportedAmount: number;
}

export interface StudentCabinetData {
  student: {
    id: string;
    fullName: string;
    grade: string;
    goal: string;
    tutorId: string | null;
    tutorName: string | null;
    retentionThreshold: number;
  };
  requests: {
    id: string;
    tutorId: string;
    tutorName: string;
    subject: string;
    topicTitle: string;
    startTime: string;
    durationMin: number;
    price: number;
    status: LessonStatus;
    isOffSchedule: boolean;
    requestExpiresAt: string | null;
    studentComment: string | null;
    tutorResponse: string | null;
  }[];
  upcomingLessons: {
    id: string;
    tutorId: string;
    tutorName: string;
    subject: string;
    topicTitle: string;
    startTime: string;
    durationMin: number;
    price: number;
    status: LessonStatus;
    isOffSchedule: boolean;
  }[];
  completedLessons: {
    id: string;
    tutorId: string;
    tutorName: string;
    subject: string;
    topicTitle: string;
    startTime: string;
    durationMin: number;
    price: number;
    status: LessonStatus;
    score: number | null;
    billingStatus: BillingStatus;
  }[];
  homeworks: StudentDetail['homeworks'];
  topics: TopicEvaluation[];
  focusTopicId: string | null;
  forgettingCurve: ForgettingCurvePoint[];
  paymentCart: PaymentCartGroup[];
  paymentSummary: {
    totalPaid: number;
    totalReported: number;
    totalUnpaid: number;
    totalPending: number;
    recentPayments: {
      id: string;
      tutorName: string;
      amount: number;
      lessonsCount: number;
      status: 'PENDING' | 'REPORTED' | 'PAID' | 'REJECTED';
      comment: string | null;
      paidAt: string;
      lessons: { id: string; topicTitle: string; startTime: string; price: number }[];
    }[];
  };
}

const TOKEN_KEY = 'tutormath_token';
const API_BASE = import.meta.env.VITE_API_URL || '/api';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Ошибка сервера (${res.status})`);
  }
  return data as T;
}

export const api = {
  auth: {
    login: (email: string, password: string) =>
      request<{ token: string; user: AuthUser }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      }),
    register: (payload: {
      email: string;
      password: string;
      fullName: string;
      role: 'TUTOR' | 'STUDENT';
      subjects?: string[];
      hourlyRate?: number;
      tutorId?: string;
      grade?: string;
      goal?: string;
    }) =>
      request<{ token: string; user: AuthUser }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    demo: (role: 'TUTOR' | 'STUDENT') =>
      request<{ token: string; user: AuthUser }>('/auth/demo', {
        method: 'POST',
        body: JSON.stringify({ role }),
      }),
    me: () => request<AuthUser>('/auth/me'),
  },
  tutors: {
    list: (params?: { q?: string; subject?: string; maxRate?: number }) => {
      const qs = new URLSearchParams();
      if (params?.q) qs.set('q', params.q);
      if (params?.subject) qs.set('subject', params.subject);
      if (params?.maxRate) qs.set('maxRate', String(params.maxRate));
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      return request<TutorSummary[]>(`/tutors${suffix}`);
    },
    get: (id: string) =>
      request<
        TutorSummary & {
          maxDailyLessons: number;
          allowOffScheduleRequests: boolean;
          requestLeadHours: number;
          paymentBank: string;
          weeklySchedule: WeeklySchedule;
          scoringWeights: ScoringWeights;
          studentsCount: number;
          lessonsCount: number;
        }
      >(`/tutors/${id}`),
    meSettings: () => request<TutorSettings>('/tutors/me/settings'),
    updateSettings: (payload: Partial<Omit<TutorSettings, 'id'>>) =>
      request<TutorSettings>('/tutors/me/settings', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    slots: (id: string, date: string, weights?: Partial<ScoringWeights>) => {
      const qs = new URLSearchParams({ date });
      if (weights?.compactness !== undefined) qs.set('wCompactness', String(weights.compactness));
      if (weights?.peak !== undefined) qs.set('wPeak', String(weights.peak));
      if (weights?.gapPenalty !== undefined) qs.set('wGap', String(weights.gapPenalty));
      if (weights?.overloadPenalty !== undefined) qs.set('wOverload', String(weights.overloadPenalty));
      return request<{
        date: string;
        isWorkingDay: boolean;
        windowStart: number;
        windowEnd: number;
        allowOffScheduleRequests: boolean;
        requestLeadHours: number;
        bookedHours: number[];
        scheduledHours: number[];
        requestedHours: number[];
        weightsUsed: ScoringWeights;
        slots: ScoredSlot[];
        offScheduleHours: number[];
      }>(`/tutors/${id}/slots?${qs.toString()}`);
    },
    book: (
      id: string,
      payload: {
        date: string;
        hour: number;
        durationMin?: number;
        subject: string;
        topicTitle?: string;
        studentComment?: string;
      },
    ) =>
      request<LessonItem>(`/tutors/${id}/book`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
  },
  students: {
    list: () => request<StudentSummary[]>('/students'),
    create: (payload: { fullName: string; email: string; grade: string; goal: string }) =>
      request<{ id: string; fullName: string; email: string; grade: string; goal: string }>('/students', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    get: (id: string, threshold?: number, topicId?: string) => {
      const qs = new URLSearchParams();
      if (threshold) qs.set('threshold', String(threshold));
      if (topicId) qs.set('topicId', topicId);
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      return request<StudentDetail>(`/students/${id}${suffix}`);
    },
    createHomework: (
      studentId: string,
      payload: { title: string; description: string; dueDays?: number; lessonId?: string },
    ) =>
      request(`/students/${studentId}/homeworks`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    reviewTopic: (studentId: string, topicId: string, scorePercent = 90) =>
      request(`/students/${studentId}/topics/${topicId}/review`, {
        method: 'POST',
        body: JSON.stringify({ scorePercent }),
      }),
    updateThreshold: (studentId: string, retentionThreshold: number) =>
      request(`/students/${studentId}/threshold`, {
        method: 'PATCH',
        body: JSON.stringify({ retentionThreshold }),
      }),
  },
  lessons: {
    list: () => request<LessonItem[]>('/lessons'),
    create: (payload: {
      studentId: string;
      subject: string;
      topicTitle: string;
      startTime: string;
      durationMin?: number;
      price?: number;
    }) =>
      request('/lessons', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    update: (
      id: string,
      payload: {
        status?: LessonStatus;
        score?: number;
        notes?: string;
        tutorResponse?: string;
        price?: number;
      },
    ) =>
      request(`/lessons/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
  },
  finances: {
    payCart: (payload: { tutorId: string; lessonIds: string[]; comment?: string }) =>
      request('/finances/cart/pay', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    manualPay: (payload: { studentId: string; lessonIds: string[]; comment?: string }) =>
      request('/finances/manual-pay', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    confirmPayment: (id: string) =>
      request(`/finances/${id}/confirm`, {
        method: 'PATCH',
      }),
    rejectPayment: (id: string, comment?: string) =>
      request(`/finances/${id}/reject`, {
        method: 'PATCH',
        body: JSON.stringify({ comment }),
      }),
  },
  analytics: {
    dashboard: (params?: { alpha?: number; rateMultiplier?: number; extraLessons?: number }) => {
      const qs = new URLSearchParams();
      if (params?.alpha !== undefined) qs.set('alpha', String(params.alpha));
      if (params?.rateMultiplier !== undefined) qs.set('rateMultiplier', String(params.rateMultiplier));
      if (params?.extraLessons !== undefined) qs.set('extraLessons', String(params.extraLessons));
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      return request<DashboardAnalytics>(`/analytics/dashboard${suffix}`);
    },
    studentCabinet: (topicId?: string) => {
      const suffix = topicId ? `?topicId=${encodeURIComponent(topicId)}` : '';
      return request<StudentCabinetData>(`/analytics/student-cabinet${suffix}`);
    },
    submitHomework: (id: string, submissionNote?: string) =>
      request(`/analytics/homeworks/${id}/submit`, {
        method: 'PATCH',
        body: JSON.stringify({ submissionNote }),
      }),
    gradeHomework: (id: string, grade: number) =>
      request(`/analytics/homeworks/${id}/grade`, {
        method: 'PATCH',
        body: JSON.stringify({ grade }),
      }),
  },
};
