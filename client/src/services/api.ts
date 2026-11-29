export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: 'TUTOR' | 'STUDENT';
  tutorProfileId: string | null;
  studentProfileId: string | null;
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
    activeStudents: number;
    completedLessons: number;
    upcomingLessons: number;
    hourlyRate: number;
    alertsCount: number;
    pendingHomeworksCount: number;
    pendingPaymentsTotal: number;
  };
  upcomingLessons: {
    id: string;
    studentId: string;
    studentName: string;
    subject: string;
    topicTitle: string;
    startTime: string;
    price: number;
  }[];
  pendingHomeworks: {
    id: string;
    studentId: string;
    studentName: string;
    title: string;
    description: string;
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
    status: string;
    score: number | null;
    notes?: string | null;
    price: number;
  }[];
  homeworks: {
    id: string;
    title: string;
    description: string;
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
  subject: string;
  topicTitle: string;
  startTime: string;
  durationMin: number;
  price: number;
  status: 'SCHEDULED' | 'COMPLETED' | 'CANCELLED';
  score: number | null;
  notes: string | null;
  studentId: string;
  studentName: string;
  tutorName: string;
}

export interface StudentCabinetData {
  student: {
    id: string;
    fullName: string;
    grade: string;
    goal: string;
    tutorId: string;
    tutorName: string;
    retentionThreshold: number;
  };
  upcomingLessons: StudentDetail['lessons'];
  completedLessons: StudentDetail['lessons'];
  homeworks: StudentDetail['homeworks'];
  topics: TopicEvaluation[];
  focusTopicId: string | null;
  forgettingCurve: ForgettingCurvePoint[];
  paymentSummary: {
    totalPaid: number;
    totalPending: number;
    recentPayments: {
      id: string;
      amount: number;
      lessonsCount: number;
      status: 'PAID' | 'PENDING';
      paidAt: string;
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
          scoringWeights: ScoringWeights;
          studentsCount: number;
          lessonsCount: number;
        }
      >(`/tutors/${id}`),
    slots: (id: string, date: string, weights?: Partial<ScoringWeights>) => {
      const qs = new URLSearchParams({ date });
      if (weights?.compactness !== undefined) qs.set('wCompactness', String(weights.compactness));
      if (weights?.peak !== undefined) qs.set('wPeak', String(weights.peak));
      if (weights?.gapPenalty !== undefined) qs.set('wGap', String(weights.gapPenalty));
      if (weights?.overloadPenalty !== undefined) qs.set('wOverload', String(weights.overloadPenalty));
      return request<{ date: string; bookedHours: number[]; weightsUsed: ScoringWeights; slots: ScoredSlot[] }>(
        `/tutors/${id}/slots?${qs.toString()}`,
      );
    },
    book: (
      id: string,
      payload: { date: string; hour: number; subject: string; topicTitle?: string; studentName?: string; studentProfileId?: string },
    ) =>
      request(`/tutors/${id}/book`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
  },
  students: {
    list: () => request<StudentSummary[]>('/students'),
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
    }) =>
      request('/lessons', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    update: (id: string, payload: { status?: string; score?: number; notes?: string }) =>
      request(`/lessons/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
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
    submitHomework: (id: string) => request(`/analytics/homeworks/${id}/submit`, { method: 'PATCH' }),
    gradeHomework: (id: string, grade: number) =>
      request(`/analytics/homeworks/${id}/grade`, {
        method: 'PATCH',
        body: JSON.stringify({ grade }),
      }),
  },
};
