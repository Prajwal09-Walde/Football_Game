/* FC Ultimate — API Utility */

const API_BASE = '/api';

export async function fetchTeams() {
  try {
    const res = await fetch(`${API_BASE}/teams/`);
    if (!res.ok) throw new Error('Failed to fetch teams');
    return await res.json();
  } catch (err) {
    console.warn('API unavailable, using default teams:', err.message);
    return null;
  }
}

export async function fetchTeamDetail(id) {
  try {
    const res = await fetch(`${API_BASE}/teams/${id}/`);
    if (!res.ok) throw new Error('Failed to fetch team');
    return await res.json();
  } catch (err) {
    console.warn('API unavailable:', err.message);
    return null;
  }
}

export async function saveMatchResult(data) {
  try {
    const res = await fetch(`${API_BASE}/matches/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return await res.json();
  } catch (err) {
    console.warn('Could not save match result:', err.message);
    return null;
  }
}
