export interface User {
  id: number;
  name: string;
  email: string;
  createdAt: string; // json has no date type, so the backend's date arrives as text
}
