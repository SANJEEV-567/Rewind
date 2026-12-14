const baseUrl = (process.env.BASE_URL || 'http://127.0.0.1:3000').replace(/\/+$/, '');
const requireSupabaseOk = process.env.REQUIRE_SUPABASE_HEALTH === '1';

async function checkEndpoint(path, init) {
  const res = await fetch(`${baseUrl}${path}`, init);
  return res;
}

async function main() {
  console.log(`Running smoke check against ${baseUrl} ...`);

  const homeRes = await checkEndpoint('/');
  if (!homeRes.ok) {
    throw new Error(`GET / returned HTTP ${homeRes.status}`);
  }
  const html = await homeRes.text();
  if (!html.includes('<title>Rewind')) {
    throw new Error('GET / did not return expected Rewind HTML shell.');
  }

  const healthRes = await checkEndpoint('/api/health');
  const healthJson = await healthRes.json();
  if (!healthRes.ok || !healthJson.ok) {
    throw new Error(`GET /api/health failed (${healthRes.status}): ${JSON.stringify(healthJson)}`);
  }
  if (requireSupabaseOk && healthJson.supabase !== 'ok') {
    throw new Error(`Supabase connection check reported "${healthJson.supabase}" on ${baseUrl}/api/health`);
  }
  console.log(`  PASS /api/health -> ok=${healthJson.ok}, supabase=${healthJson.supabase}`);

  const wsUnauth = await checkEndpoint('/api/workspace');
  if (wsUnauth.status !== 401) {
    throw new Error(`GET /api/workspace expected 401 when unauthenticated, got ${wsUnauth.status}`);
  }
  console.log('  PASS /api/workspace -> 401 unauthenticated');

  const fbUnauth = await checkEndpoint('/api/feedback', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ category: 'bug', message: 'Smoke unauth probe' }),
  });
  if (fbUnauth.status !== 401) {
    throw new Error(`POST /api/feedback expected 401 when unauthenticated, got ${fbUnauth.status}`);
  }
  console.log('  PASS /api/feedback -> 401 unauthenticated');

  const smokeEmail = process.env.SMOKE_EMAIL?.trim();
  const smokePassword = process.env.SMOKE_PASSWORD;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const supabaseAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (smokeEmail && smokePassword && supabaseUrl && supabaseAnon) {
    const authRes = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { apikey: supabaseAnon, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: smokeEmail, password: smokePassword }),
    });
    if (!authRes.ok) {
      throw new Error(`Supabase smoke login failed with HTTP ${authRes.status}`);
    }
    const authData = await authRes.json();
    const token = authData.access_token;
    const authHeaders = {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    };

    const taskTitle = `Smoke Task ${Date.now()}`;
    const createRes = await checkEndpoint('/api/tasks', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        title: taskTitle,
        notes: 'Smoke test task',
        urgent: false,
        important: true,
        dueAt: null,
        estimateMin: 15,
      }),
    });
    if (createRes.status !== 201) {
      throw new Error(`POST /api/tasks failed (${createRes.status})`);
    }
    const created = await createRes.json();

    const wsRes = await checkEndpoint('/api/workspace', { headers: { Authorization: `Bearer ${token}` } });
    const ws = await wsRes.json();
    if (!ws.tasks?.some((t) => t.id === created.task?.id)) {
      throw new Error('Created smoke task missing from GET /api/workspace after creation.');
    }

    const delRes = await checkEndpoint(`/api/tasks/${created.task.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!delRes.ok) {
      throw new Error(`Cleanup DELETE /api/tasks/${created.task.id} failed (${delRes.status})`);
    }
    console.log('  PASS authenticated Supabase task round-trip + cleanup');
  } else {
    console.log('  SKIP authenticated write round-trip (SMOKE_EMAIL/SMOKE_PASSWORD not set)');
  }

  console.log('Smoke verification complete.');
}

main().catch((err) => {
  console.error('SMOKE TEST FAILED:', err instanceof Error ? err.message : err);
  process.exit(1);
});
