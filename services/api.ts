import { DrugReqData } from '@/context/CartContext';
import { storage } from '@/utils/storage';
import { File } from 'expo-file-system';
// import { truncate } from '@/utils';

const BASE_URL = 'https://api.medicpadi.com/api';
// const BASE_URL = 'http://localhost:3000/api';
const TOKEN_KEY = 'mp_token';
const USER_KEY = 'mp_user';

// ── Token / user storage ──────────────────────────────────────────────────────

export const storeToken = (token: string) => storage.setItem(TOKEN_KEY, token);
export const getStoredToken = () => storage.getItem(TOKEN_KEY);
export const clearStoredToken = () => storage.deleteItem(TOKEN_KEY);

export const storeUser = (user: AuthUser | null) => {
  if (!user) return storage.deleteItem(USER_KEY);
  return storage.setItem(USER_KEY, JSON.stringify(user));
};
export const getStoredUser = async (): Promise<AuthUser | null> => {
  const val = await storage.getItem(USER_KEY);
  return val ? JSON.parse(val) : null;
};

export const clearStoredUser = () => storage.deleteItem(USER_KEY);

// ── Unauthorized callback (registered by AuthContext) ─────────────────────────

let _onUnauthorized: (() => void) | null = null;
export const setUnauthorizedHandler = (cb: () => void) => {
  _onUnauthorized = cb;
};

// ── HTTP helper ───────────────────────────────────────────────────────────────

function toQS(params: Record<string, any>): string {
  const pairs: string[] = [];

  for (const [key, value] of Object.entries(params)) {
    // Skip null, undefined, and empty strings
    if (value == null || value === '') continue;

    if (Array.isArray(value)) {
      // Loop through array and repeat the key
      value.forEach((item) => {
        if (item != null && item !== '') {
          pairs.push(`${encodeURIComponent(key)}=${encodeURIComponent(item)}`);
        }
      });
    } else {
      // Handle primitive values
      pairs.push(`${encodeURIComponent(key)}=${encodeURIComponent(value)}`);
    }
  }

  return pairs.length ? `?${pairs.join('&')}` : '';
}

async function request<T>(
  method: string,
  path: string,
  body?: unknown,
  token?: string | null,
  multipart?: boolean
): Promise<T> {
  let headers: Record<string, string> = {};

  if (!multipart) {
    headers['Content-Type'] = 'application/json';
  }

  if (token) headers['Authorization'] = `Bearer ${token}`;

  let finalBody: BodyInit | undefined;
  if (body !== undefined) {
    finalBody = multipart ? (body as BodyInit) : JSON.stringify(body);
  }

  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: finalBody,
  });

  const data = await res.json().catch(() => null);

  if (!res.ok) {
    if (res.status === 401) _onUnauthorized?.();
    const msg = data?.message ?? `HTTP ${res.status}`;
    throw new Error(Array.isArray(msg) ? msg.join(', ') : String(msg));
  }

  return data as T;
}

// ── Types ─────────────────────────────────────────────────────────────────────

export interface AuthUser {
  id: string;
  email: string;
  role: string;
  fullName?: string;
  isEmailVerified?: boolean;
  isVerified?: boolean;
}

export interface LoginResponse {
  token: { access_token: string };
  message: string;
  user?: AuthUser;
}

export interface RegisterData {
  email: string;
  password: string;
  role: string;
  phoneNumber: string;
  fullName: string;
}

export interface NextOfKin {
  name?: string;
  phone?: string;
  email?: string;
  relationship?: string;
}

export interface DoctorEducation {
  institution?: string;
  degree?: string;
  year?: string | number;
}

type BusinessHoursDay = { start: number | 'closed'; end: number | 'closed' };

export interface BusinessHours {
  id?: string;
  monday?: BusinessHoursDay;
  tuesday?: BusinessHoursDay;
  wednesday?: BusinessHoursDay;
  thursday?: BusinessHoursDay;
  friday?: BusinessHoursDay;
  saturday?: BusinessHoursDay;
  sunday?: BusinessHoursDay;
}

// Flat profile fields — used when profiles are embedded in lists / appointments
export interface ProfileFields {
  id?: string;
  user_id?: string;
  // Patient fields
  firstName?: string;
  lastName?: string;
  phoneNumber?: string;
  gender?: string;
  dateOfBirth?: string;
  height?: string;
  weight?: string;
  bloodGroup?: string;
  genotype?: string;
  allergies?: string[];
  emergencyContact?: string;
  nextOfKin?: NextOfKin;
  profilePicture?: { public_id: string; url: string };
  // Doctor-specific
  speciality?: string;
  licenceNumber?: string;
  bio?: string;
  costPerSession?: string;
  sessionLength?: number;
  placeOfWork?: string;
  yearsOfService?: number;
  awards?: string | null;
  education?: DoctorEducation[];
  businessHours?: BusinessHours;
  // Pharmacy / Lab
  name?: string;
  registrationNumber?: string;
  address?: string;
  isProfileComplete?: boolean;
  deliveryCost?: string;

  // rating
  rating?: number;
  totalReviews?: number;
}

// Shape returned by GET /profile/retrieve
export interface ProfileData {
  profile: ProfileFields;
  rest?: AuthUser;
}

// update business hours payload
export interface BusinessHoursUpdateData {
  monday?: BusinessHoursDay;
  tuesday?: BusinessHoursDay;
  wednesday?: BusinessHoursDay;
  thursday?: BusinessHoursDay;
  friday?: BusinessHoursDay;
  saturday?: BusinessHoursDay;
  sunday?: BusinessHoursDay;
}

// Payload accepted by PATCH /profile
export type ProfileUpdateData = Partial<ProfileFields>;

export interface AppointmentData {
  id: string;
  provider_id: string;
  patient_id: string;
  appointment_time: string;
  description?: string;
  meeting_link?: string;
  join_link?: string;
  meeting_id?: number;
  meeting_password?: string;
  sessionCost?: number;
  sessions?: number;
  status: string;
  paymentStatus?: string;
  provider?: ProfileFields;
  patient?: ProfileFields;
  createdAt?: string;
}

export interface CompleteAppointmentResponse {
  message: string;
  success: boolean;
}

export interface PaymentLinkAppointmentData extends AppointmentData {
  sessions: number;
  authorization_url: string;
  reference: string;
  access_code: string;
  total_amount: number;
  currency: string;
}

// Payment verify responses
export interface TransactionVerifyResponse {
  status: boolean;
  message: string;
  data: {
    id: number;
    domain: string;
    status: string;
    reference: string;
    gateway_response: string;
    channel: string;
    currency: string;
    ip_address: string;
    meta: {
      user_id: string;
      source_type: string;
      source_id: string;
      provider_id: string;
    };
  };
}

export interface DrugData {
  id: string;
  name: string;
  description?: string;
  price: number;
  available?: boolean;
  requiresPrescription?: boolean;
  dosage?: string;
  composition?: string;
  drugImage?: { public_id: string; url: string };
  category?: { id: string; name: string };
  stock: number | null;
  sideEffect: string;
  linkToMedWebsite: string;
  user_id?: string | null;
}

export interface DrugReqList {
  id: string;
  createdAt: string;
  updatedAt: string;
  patient_id: string;
  pharmacy_id: string;
  prescription_id: string;
  status: string;
  delivery_address: string;
  total_amount: string;
  delivery_cost: string;
  payment_status: string;
  notes: string;
}

export interface DrugReqDetail extends DrugReqList {
  items: {
    id: string;
    requisition_id: string;
    pharmacy_drug_id: string;
    medication_name: string;
    quantity: number;
    unit_price: string;
    requiresPrescription: boolean;
  }[];
}

export interface LabTestData {
  id: string;
  name: string;
  shortName?: string;
  description?: string;
  price: number;
  available?: boolean;
  TAT?: string;
  department?: { id: string; name: string };
  lab?: ProfileFields;
  lab_id?: string;
}

export interface EHRRecord {
  id: string;
  patient_id: string;
  provider_id: string;
  diagnosis?: string;
  prescription?: string;
  notes?: string;
  source_type?: EHRSourceType;
  source_id?: string;
  document_url?: string;
  createdAt: string;
  provider?: ProfileFields;
}

export type EHRSourceType =
  | 'appointment'
  | 'prescription'
  | 'lab_test'
  | 'other';

// Payload for POST /ehr/records (multipart) — send either document_url or document, not both
export interface CreateEHRRecordData {
  patient_id: string;
  source_type: EHRSourceType;
  source_id: string;
  document_url?: string;
  // document?: { uri: string; name: string; mimeType: string };
}

export type ConsentAccessLevel = 'view_only' | 'full_access';

export type ConsentStatus =
  | 'active'
  | 'pending'
  | 'revoked'
  | 'declined'
  | 'cancelled';

export interface EHRConsent {
  id: string;
  patient_id: string;
  granted_to_user_id: string;
  grantee_role: string;
  access_level: ConsentAccessLevel;
  status: ConsentStatus;
  expires_at: string;
  message?: string;
  createdAt?: string;
}

export interface Paginated<T> {
  data: T[];
  links: { first: string; last: string; next: string; previous: string };
  meta: {
    count: number;
    limit: number;
    page: number;
    total: number;
    total_pages: number;
  };
}

export enum ReviewProfileType {
  Doctor = 'doctor',
  Pharmacy = 'pharmacy',
  Laboratory = 'laboratory',
}

export interface CreateReviewPayload {
  message: string;
  rating: number;
  profile_type: ReviewProfileType;
  profile_id: string;
}

export interface ReviewResponseData {
  id?: string;
  message: string;
  rating: number;
  profile_type: ReviewProfileType;
  reviewer_id?: string;
  doctor_id?: string | null;
  pharmacy_id?: string | null;
  laboratory_id?: string | null;
}

export interface DoctorsSpecialityResponse {
  general: string;
  oncology: string;
  cardiologists: string;
  dermatologists: string;
  endocrinologists: string;
  neurologists: string;
  psychiatrists: string;
  radiologists: string;
  pathologists: string;
  others: string;
}

export interface DoctorStatsResponse {
  totalPatients: number;
  totalAppointments: number;
  scheduledAppointments: number;
  returningPatientPercent: number;
  newPatientsThisWeek: number;
  totalPatientsThisWeek: number;
  weeklyChanges: {
    totalPatients: {
      currentWeek: number;
      previousWeek: number;
      percentChange: number | null;
    };
    totalAppointments: {
      currentWeek: number;
      previousWeek: number;
      percentChange: number | null;
    };
    scheduledAppointments: {
      currentWeek: number;
      previousWeek: number;
      percentChange: number | null;
    };
  };
}

export enum NotificationType {
  APPOINTMENT = 'appointment',
  DRUG_REQUISITION = 'drug_requisition',
  TEST_REQUISITION = 'drug_requisition',
  PRESCRIPTION = 'prescription',
  PAYMENT = 'payment',
  SYSTEM = 'system',
  OTHER = 'other',
}

export interface NotificationData {
  id: string;
  createdAt: string;
  updatedAt: string;
  user_id: string;
  title: string;
  body: string;
  type: NotificationType;
  source_id: string;
  channel: string;
  is_read: boolean;
  sent_at: string;
}

export type SearchTypes =
  | 'doctors'
  | 'pharmacies'
  | 'laboratories'
  | 'drugs'
  | 'labTests';

export interface SearchResults {
  doctors: { data: ProfileFields[]; total: number };
  pharmacies: { data: ProfileFields[]; total: number };
  laboratories: { data: ProfileFields[]; total: number };
  drugs: { data: DrugData[]; total: number };
  labTests: { data: LabTestData[]; total: number };
}

export interface SubscriptionPlans {
  id: string,
  createdAt: string,
  updatedAt: string,
  code: string,
  audience: string,
  name: string,
  description: string,
  price: number,
  currency: string,
  interval: string,
  is_active: boolean,
  features: string[],
  sort_order: number
}

export interface MySubscription {

  plan: SubscriptionPlans,
}


// ── Auth ──────────────────────────────────────────────────────────────────────

export const apiRegister = (data: RegisterData) =>
  request<AuthUser>('POST', '/auth', data);

export const apiLogin = (email: string, password: string) =>
  request<LoginResponse>('POST', '/auth/login', { email, password });

export const apiLogout = (token: string) =>
  request<void>('GET', '/auth/logout', undefined, token);

export const apiRequestPasswordReset = (email: string) =>
  request<{ message: string }>(
    'POST',
    `/auth/request-password-reset?email=${encodeURIComponent(email)}`,
    { email }
  );

export const apiResetPassword = (
  email: string,
  otp: number,
  newPassword: string
) =>
  request<{ message: string }>('POST', `/auth/reset-password`, {
    email,
    otp,
    newPassword,
  });

export const apiSendVerificationEmail = (token: string) =>
  request<void>('POST', '/auth/send-verification-mail', undefined, token);

export const apiVerifyEmail = (id: string, otp: string, token: string) =>
  request<void>(
    'GET',
    `/auth/verify-email?id=${encodeURIComponent(id)}&token=${encodeURIComponent(otp)}`,
    undefined,
    token
  );

// ── Profile ───────────────────────────────────────────────────────────────────

export const apiGetProfile = (token: string) =>
  request<ProfileData>('GET', '/profile/retrieve', undefined, token);

export const apiCreateProfile = (
  data: Record<string, unknown>,
  token: string
) => request<ProfileData>('POST', '/profile', data, token);

export const apiUpdateProfile = (data: ProfileUpdateData, token: string) =>
  request<ProfileData>('PATCH', '/profile', data, token);

export const apiUploadProfilePicture = async (
  imageUri: string,
  token: string
): Promise<ProfileData> => {
  const file = new File(imageUri);
  const formData = new FormData();

  formData.append('image', file);

  return request<ProfileData>(
    'POST',
    '/profile/profile-picture',
    formData,
    token,
    true
  );
};

export const apiGetProfileById = (
  id: string,
  role: 'consultant' | 'lab' | 'pharmacy' | 'patient',
  token: string
) =>
  request<ProfileData>('GET', `/profile/${id}?role=${role}`, undefined, token);

export const apiListProfiles = (
  params: Record<
    string,
    string | number | string[] | number[] | undefined
  > = {},
  token: string
) =>
  request<Paginated<ProfileFields>>(
    'GET',
    `/profile${toQS(params)}`,
    undefined,
    token
  );

export const fetchDoctorsSpeciality = (token: string) =>
  request<DoctorsSpecialityResponse>(
    'GET',
    '/profile/doctors/speciality',
    undefined,
    token
  );

export const getDoctorsPatients = (
  params: Record<
    string,
    string | number | string[] | number[] | undefined
  > = {},
  token: string
) =>
  request<Paginated<ProfileFields>>(
    'GET',
    `/orders/appointments/list/patients${toQS(params)}`,
    undefined,
    token
  );

export const updateBusinessHours = (
  data: BusinessHoursUpdateData,
  token: string
) => request<ProfileData>('PATCH', '/profile/business-hours', data, token);

// ── Appointments ──────────────────────────────────────────────────────────────

export const apiGetAppointments = (
  params: Record<
    string,
    string | number | string[] | number[] | undefined
  > = {},
  token: string
) =>
  request<Paginated<AppointmentData>>(
    'GET',
    `/orders/appointments${toQS(params)}`,
    undefined,
    token
  );

export const apiGetOneAppointment = (id: string, token: string) =>
  request<AppointmentData | PaymentLinkAppointmentData>(
    'GET',
    `/orders/appointments/${id}`,
    undefined,
    token
  );

export interface ZoomSignatureResponse {
  signature: string;
}

export interface ZoomZAK {
  zak: string;
}

export const apiGetZoomSignature = (id: string, token: string) =>
  request<ZoomSignatureResponse>(
    'GET',
    `/orders/appointments/${id}/signature`,
    undefined,
    token
  );

export const apiGetZAK = (id: string, token: string) =>
  request<ZoomZAK>('GET', `/orders/appointments/${id}/zak`, undefined, token);

export const apiCompleteAppointment = (id: string, token: string) =>
  request<CompleteAppointmentResponse>(
    'PATCH',
    `/orders/appointments/${id}/complete`,
    undefined,
    token
  );

export const apiConfirmAppointment = (id: string, token: string) =>
  request<CompleteAppointmentResponse>(
    'PATCH',
    `/orders/appointments/${id}/confirm`,
    undefined,
    token
  );

export const apiBookAppointment = (
  data: {
    provider_id: string;
    appointment_time: string;
    description?: string;
    meeting_link?: string;
    sessionCost?: number;
    sessions?: number;
  },
  token: string
) => request<AppointmentData>('POST', '/orders/appointments', data, token);

export const apiUpdateAppointment = (
  id: string,
  data: Partial<AppointmentData>,
  token: string
) =>
  request<AppointmentData>('PATCH', `/orders/appointments/${id}`, data, token);

export const apiAcceptAppointment = (id: string, token: string) =>
  request<AppointmentData>(
    'GET',
    `/orders/appointments/${id}/accept`,
    undefined,
    token
  );

export const apiCancelAppointment = (id: string, token: string) =>
  request<void>('DELETE', `/orders/appointments/${id}`, undefined, token);

export const apiGetDoctorAppointments = (doctorId: string, token: string) =>
  request<{ data: AppointmentData[] }>(
    'GET',
    `/orders/appointment?id=${doctorId}`,
    undefined,
    token
  );

// ── Pharmacy Drugs ────────────────────────────────────────────────────────────

export const apiGetDrugs = (
  params: Record<string, string | number> = {},
  token: string
) =>
  request<Paginated<DrugData>>(
    'GET',
    `/services/pharmacy/drugs${toQS(params)}`,
    undefined,
    token
  );

export const apiGetDrugById = (id: string, token: string) =>
  request<DrugData>('GET', `/services/pharmacy/drugs/${id}`, undefined, token);

// ── Lab Tests ─────────────────────────────────────────────────────────────────

export const apiGetLabTests = (
  params: Record<string, string | number> = {},
  token: string
) =>
  request<Paginated<LabTestData>>(
    'GET',
    `/services/lab/tests${toQS(params)}`,
    undefined,
    token
  );

// ── EHR Records ───────────────────────────────────────────────────────────────

export const apiGetEHRRecords = (
  params: Record<string, string | number> = {},
  token: string
) =>
  request<Paginated<EHRRecord>>(
    'GET',
    `/ehr/records${toQS(params)}`,
    undefined,
    token
  );

export const apiCreateEHRRecord = (
  data: CreateEHRRecordData,
  token: string
) => {
  const formData = new FormData();

  formData.append('patient_id', data.patient_id);
  formData.append('source_type', data.source_type);
  formData.append('source_id', data.source_id);
  if (data.document_url) {
    formData.append('document_url', data.document_url);
  }
  // else if (data.document) {
  //   formData.append('document', new File(data.document.uri));
  // }

  return request<EHRRecord>('POST', '/ehr/records', formData, token, true);
};

export const apiGetConsentList = (
  params: Record<string, string | number> = {},
  token: string
) =>
  request<Paginated<EHRConsent>>(
    'GET',
    `/ehr/consents${toQS(params)}`,
    undefined,
    token
  );

export const apiRequestConsent = (
  data: {
    patient_id: string;
    access_level: ConsentAccessLevel;
    message?: string;
  },
  token: string
) => request<EHRConsent>('POST', `/ehr/consents/request`, data, token);

export const apiAcceptConsent = (id: string, token: string) =>
  request<EHRConsent>('POST', `/ehr/consents/${id}/approve`, undefined, token);

export const apiDeclineConsent = (id: string, token: string) =>
  request<EHRConsent>('POST', `/ehr/consents/${id}/decline`, undefined, token);

export const apiRevokeConsent = (id: string, token: string) =>
  request('DELETE', `/ehr/consents/${id}`, undefined, token);

export const apiUpdateConsent = (
  id: string,
  data: {
    access_level?: ConsentAccessLevel;
  },
  token: string
) => request<EHRConsent>('PATCH', `/ehr/consents/${id}`, data, token);

// ── Test Requisitions ─────────────────────────────────────────────────────────

export const apiGetTestRequisitions = (
  params: Record<string, string | number> = {},
  token: string
) =>
  request<Paginated<Record<string, unknown>>>(
    'GET',
    `/orders/test-requisitions${toQS(params)}`,
    undefined,
    token
  );

// ── Drug Requisitions ─────────────────────────────────────────────────────────

export const apiCreateDrugRequisition = (
  data: DrugReqData & { patient_id: string },
  token: string
) =>
  request<
    Partial<
      DrugReqData & {
        total_amount: number;
        tranx: {
          reference: string;
          authorization_url: string;
        };
      }
    >
  >('POST', '/orders/drug-requisitions', data, token);

export const apiListDrugRequisition = (
  params: Record<string, string | number | undefined> = {},
  token: string
) =>
  request<Paginated<DrugReqList>>(
    'GET',
    `/orders/drug-requisitions${toQS(params)}`,
    undefined,
    token
  );

export const apiGetDrugRequisition = (id: string, token: string) =>
  request<DrugReqDetail>(
    'GET',
    `/orders/drug-requisitions/${id}`,
    undefined,
    token
  );

export const apiReceiveDrugRequisition = (id: string, token: string) =>
  request<unknown>(
    'GET',
    `/orders/drug-requisitions/${id}/receive`,
    undefined,
    token
  );

export const apiCancelDrugRequisition = (id: string, token: string) =>
  request<{ message: string }>(
    'DELETE',
    `/orders/drug-requisitions/${id}`,
    undefined,
    token
  );

// ── Transactions and Wallet ─────────────────────────────────────────────────────────

export const apiVerifyTransaction = (reference: string, token: string) =>
  request<TransactionVerifyResponse>(
    'GET',
    `/transactions/verify/${reference}`,
    undefined,
    token
  );

// ── Reviews ─────────────────────────────────────────────────────────

export const apiSubmitReview = (data: CreateReviewPayload, token: string) =>
  request<ReviewResponseData>('POST', '/profile/reviews', data, token);

// ── Stats and search ────────────────────────────────────────────────────

export const apiGetDoctorStats = (token: string) =>
  request<DoctorStatsResponse>('GET', '/orders/stats/doctor', undefined, token);

export const apiSearch = (
  params: {
    q: string;
    limit?: number;
    types?: SearchTypes;
  },
  token: string
) => request<SearchResults>('GET', `/search${toQS(params)}`, undefined, token);

// ── Notification ─────────────────────────────────────────────────────────

export const apiRegisterDeviceNotif = (
  token: string,
  data: {
    token: string;
    platform: string;
    deviceName: string;
  }
) => request('POST', '/notifications/devices', data, token);

export const getUnreadCount = (token: string) =>
  request<{ count: number }>(
    'GET',
    '/notifications/unread-count',
    undefined,
    token
  );

export const apiGetNotifications = (
  params: Record<string, string | number | undefined> = {},
  token: string
) =>
  request<Paginated<NotificationData>>(
    'GET',
    `/notifications${toQS(params)}`,
    undefined,
    token
  );

export const apiMarkNotificationRead = (id: string, token: string) =>
  request<NotificationData>(
    'PATCH',
    `/notifications/${id}/read`,
    undefined,
    token
  );

export const apiMarkAllNotificationsRead = (token: string) =>
  request<void>('PATCH', '/notifications/read-all', undefined, token);


// ── Subscription ─────────────────────────────────────────────────────────
export const getSubscriptionPlans = (token: string) =>
  request<SubscriptionPlans[]>('GET', '/profile/subscriptions/plans', undefined, token);

export const getMySubscription = (token: string) =>
  request<MySubscription>('GET', '/profile/subscriptions/me', undefined, token);

export const subscribeToPlan = (planCode: string, token: string) =>
  request<{ message: string; authorization_url: string }>(
    'POST',
    `/profile/subscriptions/subscribe`,
    {plan: planCode},
    token
  );

export const cancelSubscription = (token: string) =>
  request<{ message: string }>(
    'POST',
    `/profile/subscriptions/cancel`,
    undefined,
    token
  );


// ── AI Assistant ───────────────────────────────────────────────────────

export interface AiAgentMessageRequest {
  sessionId?: string;
  message: string;
}

export interface AiAgentMessageResponse {
  sessionId: string;
  reply: string;
}

export interface AiAgentActionRequest {
  sessionId: string;
}

export interface AiChatResponse {
  reply: string;
  model?: string;
  usage?: {
    inputTokens: number;
    outputTokens: number;
  };
}

export interface AiChatHistoryMessage {
  id?: string;
  role: string;
  content: string;
  createdAt?: string;
}

export interface AiChatHistoryResponse {
  sessionId: string;
  messages: AiChatHistoryMessage[];
}

export interface AiProcessorRequest {
  content: string;
  operation: 'analyze';
  instructions: string;
}

export const apiSendAiAgentMessage = (
  data: AiAgentMessageRequest,
  token: string
) =>
  request<AiAgentMessageResponse>(
    'POST',
    '/ai/agent/messages',
    data,
    token
  );

export const apiConfirmAiAgentAction = (
  actionId: string,
  data: AiAgentActionRequest,
  token: string
) =>
  request<unknown>(
    'POST',
    `/ai/agent/actions/${encodeURIComponent(actionId)}/confirm`,
    data,
    token
  );

export const apiRejectAiAgentAction = (
  actionId: string,
  data: AiAgentActionRequest,
  token: string
) =>
  request<unknown>(
    'POST',
    `/ai/agent/actions/${encodeURIComponent(actionId)}/reject`,
    data,
    token
  );

export const apiPostAiAgentSession = (sessionId: string, token: string) =>
  request<unknown>(
    'POST',
    `/ai/agent/sessions/${encodeURIComponent(sessionId)}`,
    undefined,
    token
  );

export const apiProcessAiRequest = (
  data: AiProcessorRequest,
  token: string
) => request<unknown>('POST', '/ai/processor', data, token);

export const apiSendAiChatMessage = (
  data: { message: string },
  token: string
) => request<AiChatResponse>('POST', '/ai/chat/', data, token);

export const apiGetAiChatHistory = (sessionId: string, token: string) =>
  request<AiChatHistoryResponse>(
    'GET',
    `/ai/chat/history/${encodeURIComponent(sessionId)}`,
    undefined,
    token
  );
