// Google Calendar for the version on its own web address. The sign-in stays in this tab's memory and is never stored.
(function (root) {
  const ID = root.CROSSTOWN?.googleClientId || '', SCOPE = 'https://www.googleapis.com/auth/calendar.events', URL_ = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
  let token = '', until = 0, script;
  const load = () => script ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.onload = ok; s.onerror = () => { script = null; no({ code: 'server_unavailable' }); }; document.head.append(s); });
  async function signIn() {
    if (token && Date.now() < until) return;
    await load();
    await new Promise((ok, no) => google.accounts.oauth2.initTokenClient({
      client_id: ID, scope: SCOPE, error_callback: () => no({ code: 'approval_required' }),
      callback: r => { if (r.error || !google.accounts.oauth2.hasGrantedAllScopes(r, SCOPE)) return no({ code: 'approval_required' }); token = r.access_token; until = Date.now() + (r.expires_in - 60) * 1000; ok(); },
    }).requestAccessToken());
  }
  async function call(method, path, query, body) {
    if (!token || Date.now() >= until) throw { code: 'signin' };
    let r; try { r = await fetch(URL_ + path + '?' + new URLSearchParams(query), { method, headers: { Authorization: 'Bearer ' + token, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify(body) }); } catch { throw { code: 'server_unavailable' }; }
    if (r.status === 401) { token = ''; throw { code: 'signin' }; }
    if (method === 'DELETE' && r.status === 410) return {};
    if (!r.ok) throw { code: r.status === 429 ? 'rate_limited' : r.status === 403 ? 'approval_required' : r.status >= 500 ? 'server_unavailable' : 'tool_error' };
    return r.status === 204 ? {} : r.json();
  }
  // "2026-12-25T09:00:00" on a New York clock, as an exact moment
  function moment(local, zone) {
    const guess = new Date(local + 'Z'), p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(guess).map(x => [x.type, +x.value]));
    return new Date(2 * guess - Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second)).toISOString();
  }
  const body = i => ({ summary: i.summary, location: i.location, ...(i.description ? { description: i.description } : {}), start: { dateTime: i.startTime, timeZone: i.timeZone }, end: { dateTime: i.endTime, timeZone: i.timeZone } });
  // Same calls as the claude.ai calendar connection, so app.js does not need to know which one it has
  const TOOLS = {
    async list_events(i) { const d = await call('GET', '', { timeMin: moment(i.startTime, i.timeZone), timeMax: moment(i.endTime, i.timeZone), singleEvents: 'true', orderBy: 'startTime', maxResults: '250', ...(i.pageToken ? { pageToken: i.pageToken } : {}) }); return { events: d.items || [], nextPageToken: d.nextPageToken }; },
    create_event: i => call('POST', '', { sendUpdates: 'none' }, body(i)),
    update_event: i => call('PATCH', '/' + encodeURIComponent(i.eventId), { sendUpdates: 'none' }, body(i)),
    delete_event: i => call('DELETE', '/' + encodeURIComponent(i.eventId), { sendUpdates: 'none' }),
  };
  root.GoogleCal = ID ? { signIn, signOut() { if (token) root.google?.accounts.oauth2.revoke(token); token = ''; }, callTool: async (_, tool, input) => ({ payload: await TOOLS[tool](input) }) } : null;
  if (ID && !root.claude) load().catch(() => {});
})(window);
