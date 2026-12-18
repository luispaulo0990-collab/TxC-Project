// server/backup/sharepoint.js
// Backup de cada obra salva como JSON numa pasta do SharePoint (Microsoft Graph).
// Usa o mesmo app do login (ENTRA_*) com permissão de aplicativo Sites.Selected.
// O SharePoint guarda o histórico de versões de cada arquivo.

const env = (k) => process.env[k]?.trim().replace(/^(['"])(.*)\1$/, '$2') || null;
const SITE = () => env('SHAREPOINT_SITE') ?? 'unitaengenharia.sharepoint.com:/sites/planejamento-controle';
const FOLDER = () => env('SHAREPOINT_BACKUP_FOLDER') ?? '01- Equipe/05 - Backups TxC';

let token = null; // { value, exp }
let siteId = null;

async function graphToken() {
  if (token && token.exp > Date.now() + 60_000) return token.value;
  const res = await fetch(`https://login.microsoftonline.com/${encodeURIComponent(env('ENTRA_TENANT_ID'))}/oauth2/v2.0/token`, {
    method: 'POST',
    body: new URLSearchParams({
      client_id: env('ENTRA_CLIENT_ID'),
      client_secret: env('ENTRA_CLIENT_SECRET'),
      scope: 'https://graph.microsoft.com/.default',
      grant_type: 'client_credentials',
    }),
  });
  const j = await res.json();
  if (!res.ok) throw new Error(`token Graph: ${j.error_description || res.status}`);
  token = { value: j.access_token, exp: Date.now() + j.expires_in * 1000 };
  return token.value;
}

async function graph(path, init = {}) {
  const res = await fetch(`https://graph.microsoft.com/v1.0${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${await graphToken()}`, ...init.headers },
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Graph ${res.status}: ${j.error?.message || path}`);
  return j;
}

const safeName = (s) => String(s ?? '').replace(/[\\/:*?"<>|#%]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, 80);

export async function backupObra(obra) {
  if (!env('ENTRA_CLIENT_SECRET') || env('SHAREPOINT_BACKUP') === 'off' || !obra?.id) return;
  try {
    siteId ??= (await graph(`/sites/${SITE()}`)).id;
    const nome = safeName(obra.nome || obra.name || obra.titulo);
    const file = `${nome ? `${nome} - ` : ''}${safeName(obra.id)}.json`;
    const path = encodeURI(`${FOLDER()}/${file}`);
    await graph(`/sites/${siteId}/drive/root:/${path}:/content`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(obra, null, 2),
    });
  } catch (err) {
    // backup nunca impede salvar a obra
    console.warn('Backup SharePoint falhou:', err.message);
  }
}
