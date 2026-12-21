// what the api sends back, as the frontend sees it. dates arrive as text because json has no date type

export interface ErrorResponse {
  success: false;
  message: string;
}

export interface MessageResponse {
  success: true;
  message: string;
}

export interface UserResponse {
  success: true;
  user: { id: number; name: string; email: string; createdAt: string };
}

export interface NoteJson {
  id: number;
  title: string;
  content: string;
  version: number;
  starred: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface NoteResponse {
  success: true;
  note: NoteJson;
}

export interface NoteListResponse {
  success: true;
  notes: NoteJson[];
  pagination: { page: number; limit: number; total: number };
}

export interface HealthResponse {
  status: 'ok' | 'degraded';
  database: 'up' | 'down';
  uptime: number;
}
