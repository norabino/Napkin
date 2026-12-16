import { apiUrl } from './api';
import { clearSession, getSession } from './session';

// ---------------------------------------------------------------------------
// Facturation — montants en centimes
// ---------------------------------------------------------------------------

export type PaymentMethod = 'CARD' | 'CHECK' | 'CASH' | 'TRANSFER';
export const PAYMENT_METHODS: PaymentMethod[] = ['CARD', 'CHECK', 'CASH', 'TRANSFER'];
export const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  CARD: 'Carte bancaire',
  CHECK: 'Chèque',
  CASH: 'Espèces',
  TRANSFER: 'Virement',
};

export interface InvoiceIssuer {
  fullName: string;
  status: string;
  address: string;
  email: string;
  rpps: string;
  siret: string;
}

export interface InvoiceLine {
  description: string;
  quantity: number;
  unitPriceCents: number;
  amountCents: number;
}

export interface Invoice {
  id: string;
  number: string; // AAAA-NNNN
  date: string; // @db.Date (ISO, minuit UTC) → dayOf()
  issuer: InvoiceIssuer; // figé à l'émission
  recipient: { name: string; email: string }; // figé à l'émission
  lines: InvoiceLine[];
  totalCents: number;
  status: 'PENDING' | 'PAID';
  paidAt: string | null;
  paymentMethod: PaymentMethod | null;
  patientId: string | null;
  emailedAt: string | null;
  // Côté Clara seulement
  emailError?: string | null;
  appointment?: { id: string; date: string } | null;
  patient?: { id: string; firstName: string; lastName: string; email: string; status: string; avatarUpdatedAt: string | null } | null;
}

export interface BillingSettings {
  issuer: InvoiceIssuer;
  sequence: { year: number; next: number; minNext: number; lastDate: string | null };
  mailConfigured: boolean;
  // off : pas de SMTP ; capture : boîte de dev Mailpit (rien n'arrive vraiment) ; smtp : envoi réel
  mailMode: 'off' | 'capture' | 'smtp';
}

export interface BillingService {
  id: string;
  label: string;
  priceCents: number;
}

export interface BillableAppointment {
  id: string;
  date: string;
  objectives: string | null;
  first: boolean; // premier rendez-vous du patient → « 1ère consultation »
}

export interface Revenue {
  year: number;
  months: { month: number; totalCents: number; count: number }[];
  quarters: { quarter: number; totalCents: number }[];
  totalCents: number;
  pending: { totalCents: number; count: number };
  years: number[];
}

// PATIENT : déposé par le patient (ordonnance…) ; RENPHO : rapport de pesée déposé par Clara (aperçu en images)
export interface PatientDocument {
  id: string;
  name: string;
  mime: string;
  size: number;
  category: 'PATIENT' | 'RENPHO';
  reportDate: string | null; // rapport Renpho : jour de la pesée
  pageCount: number;
  createdAt: string;
}

export const ISSUER_LABELS: Record<keyof InvoiceIssuer, string> = {
  fullName: 'Nom et prénom',
  status: 'Statut',
  address: 'Adresse',
  email: 'Email',
  rpps: 'N° RPPS',
  siret: 'N° SIRET',
};
export const missingIssuerFields = (issuer: InvoiceIssuer) =>
  (Object.keys(ISSUER_LABELS) as (keyof InvoiceIssuer)[]).filter((k) => !issuer[k].trim()).map((k) => ISSUER_LABELS[k]);

export const formatInvoiceNumber = (year: number, seq: number) => `${year}-${String(seq).padStart(4, '0')}`;

// 6050 → « 60,50 € »
export const formatEuros = (cents: number) =>
  (cents / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2 });

// « 60 », « 60,5 » → 6050 (null si invalide)
export function parseEuros(v: string): number | null {
  const n = Number.parseFloat(v.replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
}
// 6050 → « 60,50 » (valeur d'un champ de saisie)
export const centsToInput = (cents: number) => (cents / 100).toFixed(2).replace('.', ',').replace(/,00$/, '');

// Colonne @db.Date → clé AAAA-MM-JJ, puis affichage « 4 nov. 2026 »
export const dayOf = (iso: string) => iso.slice(0, 10);
export const formatDay = (iso: string, month: 'long' | 'short' = 'long') =>
  new Date(`${dayOf(iso)}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month, year: 'numeric' });

export const MONTH_SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
export const MONTH_LONG = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

// ---------------------------------------------------------------------------
// Fichiers protégés (PDF de facture, CSV, documents) : le header Authorization ne passe pas par un lien,
// on les charge donc en blob (comme lib/authImage.ts) avant de les ouvrir ou de les enregistrer.
// ---------------------------------------------------------------------------
async function fetchAuthBlob(path: string): Promise<Blob> {
  const token = getSession()?.token;
  const res = await fetch(apiUrl(path), { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (res.status === 401) {
    clearSession();
    window.location.href = '/login';
  }
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(data?.error || `Erreur HTTP ${res.status}`);
  }
  return res.blob();
}

// Enregistre le fichier sous `filename`
export async function downloadAuthFile(path: string, filename: string) {
  const url = URL.createObjectURL(await fetchAuthBlob(path));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

// Ouvre le fichier dans un nouvel onglet (PDF, image). L'onglet est ouvert avant le chargement :
// un window.open après un await serait bloqué par le navigateur.
export async function openAuthFile(path: string) {
  const tab = window.open('', '_blank');
  try {
    const url = URL.createObjectURL(await fetchAuthBlob(path));
    if (tab) tab.location.href = url;
    else window.location.href = url;
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (err) {
    tab?.close();
    throw err;
  }
}

// Ouvre la fenêtre d'impression du navigateur sur le fichier (PDF), dans un cadre invisible
export async function printAuthFile(path: string) {
  const url = URL.createObjectURL(await fetchAuthBlob(path));
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0';
  frame.src = url;
  frame.onload = () => {
    try {
      frame.contentWindow?.focus();
      frame.contentWindow?.print();
    } catch {
      window.open(url, '_blank'); // impression bloquée dans un cadre : le PDF s'ouvre dans un onglet
    }
  };
  document.body.appendChild(frame);
  setTimeout(() => {
    frame.remove();
    URL.revokeObjectURL(url);
  }, 120_000);
}

export const invoicePdfPath = (invoice: Pick<Invoice, 'id'>) => `/api/invoices/${invoice.id}/pdf`;
export const invoiceFileName = (invoice: Pick<Invoice, 'number'>) => `Facture-${invoice.number}.pdf`;

// ---------------------------------------------------------------------------
// Documents du patient : PDF tel quel, photo réduite en JPEG (une photo de téléphone dépasse vite 5 Mo)
// ---------------------------------------------------------------------------
export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;

const readAsDataUrl = (file: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Lecture du fichier impossible.'));
    reader.readAsDataURL(file);
  });

export async function documentToDataUrl(file: File): Promise<{ name: string; data: string }> {
  if (file.type === 'application/pdf') {
    if (file.size > MAX_DOCUMENT_BYTES) throw new Error('PDF trop lourd (5 Mo maximum).');
    return { name: file.name, data: await readAsDataUrl(file) };
  }
  if (!file.type.startsWith('image/')) throw new Error('Format accepté : PDF ou photo.');
  // Photo : 2000 px sur le grand côté, assez pour lire une ordonnance
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error("Traitement de l'image impossible.");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const data = canvas.toDataURL('image/jpeg', 0.85);
  const name = file.name.replace(/\.[^.]+$/, '') + '.jpg';
  return { name, data };
}

export const formatSize = (bytes: number) =>
  bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} Ko` : `${(bytes / 1024 / 1024).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Mo`;
