
const API_URL = import.meta.env.VITE_GAS_API_URL || "";

export async function api(action, payload = {}, token = "") {
  if (!API_URL) {
    throw new Error(
      "URL Google Apps Script belum diatur di .env.local"
    );
  }

  let response;

  try {
    response = await fetch(API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "text/plain;charset=utf-8",
      },
      body: JSON.stringify({
        action,
        payload,
        token,
      }),
      redirect: "follow",
    });
  } catch (error) {
    console.error("GAS CONNECTION ERROR:", error);

    throw new Error(
      "Gagal menghubungi Google Apps Script. Periksa URL, deployment, dan koneksi."
    );
  }

  const raw = await response.text();

console.log("GAS RESPONSE STATUS:", response.status);
console.log("GAS RESPONSE URL:", response.url);
console.log("GAS RESPONSE TYPE:", response.headers.get("content-type"));
console.log("GAS RAW RESPONSE:", raw);

  let result;

  try {
    result = JSON.parse(raw);
  } catch {
    throw new Error(
      "Respons GAS bukan JSON. Periksa deployment dan fungsi doPost()."
    );
  }

  if (!response.ok || !result.success) {
    throw new Error(
      result?.error?.message ||
      result?.error ||
      `HTTP Error ${response.status}`
    );
  }

  return result.data;
}

export function getApiUrl() {
  return API_URL;
}
