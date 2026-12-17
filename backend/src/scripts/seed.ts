import 'dotenv/config';
import { supabaseAdmin } from '../lib/supabase';
import { evaluateBreakRules } from '../services/calculations';
import type { BreakRule, UserRole } from '../types/models';

interface SeedUserSpec {
  email: string;
  password: string;
  name: string;
  role: UserRole;
  weekly_target_hours: number;
}

const SEED_USERS: SeedUserSpec[] = [
  {
    email: 'admin@orderking.dev',
    password: 'Admin123!',
    name: 'Shaimaa Hassan',
    role: 'admin',
    weekly_target_hours: 40,
  },
  {
    email: 'employee@orderking.dev',
    password: 'Employee123!',
    name: 'Mahmoud Adel',
    role: 'employee',
    weekly_target_hours: 40,
  },
  {
    email: 'sarah@orderking.dev',
    password: 'Employee123!',
    name: 'Sarah Nabil',
    role: 'employee',
    weekly_target_hours: 40,
  },
  {
    email: 'omar@orderking.dev',
    password: 'Employee123!',
    name: 'Omar Farouk',
    role: 'employee',
    weekly_target_hours: 35,
  },
  {
    email: 'nadia@orderking.dev',
    password: 'Employee123!',
    name: 'Nadia Mansour',
    role: 'employee',
    weekly_target_hours: 40,
  },
  {
    email: 'karim@orderking.dev',
    password: 'Employee123!',
    name: 'Karim Tarek',
    role: 'employee',
    weekly_target_hours: 40,
  },
];

const LOCATIONS = ['Cairo HQ', 'Zamalek Kitchen', 'Maadi Hub', 'New Cairo Branch'];

async function ensureUser(spec: SeedUserSpec): Promise<string> {
  const { data: listData, error: listError } = await supabaseAdmin.auth.admin.listUsers({
    page: 1,
    perPage: 200,
  });
  if (listError) throw listError;

  const existing = listData.users.find(
    (u) => u.email?.toLowerCase() === spec.email.toLowerCase()
  );

  let userId: string;
  if (existing) {
    userId = existing.id;
    await supabaseAdmin.auth.admin.updateUserById(userId, {
      password: spec.password,
      email_confirm: true,
      user_metadata: { name: spec.name },
      app_metadata: { role: spec.role },
    });
  } else {
    const { data: created, error: createError } = await supabaseAdmin.auth.admin.createUser({
      email: spec.email,
      password: spec.password,
      email_confirm: true,
      user_metadata: { name: spec.name },
      app_metadata: { role: spec.role },
    });
    if (createError || !created.user) {
      throw createError ?? new Error(`Failed creating user ${spec.email}`);
    }
    userId = created.user.id;
  }

  const { error: profileError } = await supabaseAdmin.from('profiles').upsert(
    {
      id: userId,
      name: spec.name,
      email: spec.email,
      role: spec.role,
      weekly_target_hours: spec.weekly_target_hours,
    },
    { onConflict: 'id' }
  );
  if (profileError) throw profileError;

  return userId;
}

function isoAtUtc(dayOffset: number, hour: number, minute = 0): string {
  const now = new Date();
  const d = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + dayOffset, hour, minute, 0)
  );
  return d.toISOString();
}

async function seed() {
  console.log('Seeding Time Tracker database...');

  const userIds = new Map<string, string>();
  for (const spec of SEED_USERS) {
    const id = await ensureUser(spec);
    userIds.set(spec.email, id);
    console.log(`  - User ready: ${spec.email} (${spec.role})`);
  }

  const adminId = userIds.get('admin@orderking.dev')!;
  const employeeSpecs = SEED_USERS.filter((u) => u.role === 'employee');
  const employeeIds = employeeSpecs.map((u) => userIds.get(u.email)!);

  // Clear existing seeded shifts/entries for these employees so seed is safely re-runnable
  await supabaseAdmin.from('time_entries').delete().in('user_id', employeeIds);
  await supabaseAdmin.from('shifts').delete().in('user_id', employeeIds);

  // Ensure default break rule exists
  const { data: existingRules } = await supabaseAdmin
    .from('break_rules')
    .select('id, min_work_minutes, required_break_minutes, description, is_active')
    .eq('is_active', true)
    .returns<BreakRule[]>();

  let rules = existingRules ?? [];
  if (rules.length === 0) {
    const { data: insertedRule, error: ruleErr } = await supabaseAdmin
      .from('break_rules')
      .insert({
        min_work_minutes: 360,
        required_break_minutes: 30,
        description: '30 min break required after 6 hours of work',
        is_active: true,
      })
      .select()
      .single<BreakRule>();
    if (ruleErr) throw ruleErr;
    rules = [insertedRule];
  }

  let shiftsCount = 0;
  let entriesCount = 0;

  // Create 14 days of historical shifts + entries (-13 .. 0) and 5 upcoming days (1 .. 5)
  for (let empIndex = 0; empIndex < employeeIds.length; empIndex++) {
    const empId = employeeIds[empIndex];
    const location = LOCATIONS[empIndex % LOCATIONS.length];

    for (let dayOffset = -13; dayOffset <= 5; dayOffset++) {
      const dateCheck = new Date(Date.now() + dayOffset * 86400000);
      const dow = dateCheck.getUTCDay();
      // Skip Fridays & Saturdays for some realism (or skip weekends 5/6)
      if (dow === 5 || (dow === 6 && empIndex % 2 === 0)) continue;

      const plannedStart = isoAtUtc(dayOffset, 9, 0);
      const plannedEnd = isoAtUtc(dayOffset, 17, 0);

      const { data: shift, error: shiftErr } = await supabaseAdmin
        .from('shifts')
        .insert({
          user_id: empId,
          planned_start: plannedStart,
          planned_end: plannedEnd,
          location,
          status: 'scheduled',
        })
        .select('id')
        .single<{ id: string }>();

      if (shiftErr) throw shiftErr;
      shiftsCount++;

      // Past completed days (-13 to -1)
      if (dayOffset < 0) {
        const isLateDay = (Math.abs(dayOffset) + empIndex) % 5 === 0;
        const isOvertimeDay = (Math.abs(dayOffset) + empIndex) % 4 === 0;
        const isMissedBreakDay = empIndex === 1 && dayOffset === -2;

        const lateMinutes = isLateDay ? 18 + empIndex * 3 : 0;
        const clockIn = isoAtUtc(dayOffset, 9, lateMinutes);
        const clockOutHour = isOvertimeDay ? 19 : 17;
        const clockOutMin = isOvertimeDay ? 15 : 5;
        const clockOut = isoAtUtc(dayOffset, clockOutHour, clockOutMin);

        const breakDuration = isMissedBreakDay ? 10 : 35;
        const breakStart = isoAtUtc(dayOffset, 13, 0);
        const breakEnd = isoAtUtc(dayOffset, 13, breakDuration);

        const grossMinutes = Math.round(
          (new Date(clockOut).getTime() - new Date(clockIn).getTime()) / 60000
        );
        const workedMinutes = grossMinutes - breakDuration;
        const evaluation = evaluateBreakRules(workedMinutes, breakDuration, rules);

        let status: 'pending' | 'approved' | 'corrected' = 'approved';
        let correctedBy: string | null = null;
        let correctionNote: string | null = null;

        if (dayOffset >= -2) {
          status = 'pending';
        }
        if (empIndex === 0 && dayOffset === -3) {
          status = 'corrected';
          correctedBy = adminId;
          correctionNote = 'Adjusted clock-out per manager verification at Cairo HQ.';
        }

        const { data: entry, error: entryErr } = await supabaseAdmin
          .from('time_entries')
          .insert({
            user_id: empId,
            shift_id: shift.id,
            clock_in: clockIn,
            clock_out: clockOut,
            status,
            corrected_by: correctedBy,
            correction_note: correctionNote,
            break_rule_met: evaluation.met,
            break_warning: evaluation.warning,
          })
          .select('id')
          .single<{ id: string }>();

        if (entryErr) throw entryErr;
        entriesCount++;

        const { error: breakErr } = await supabaseAdmin.from('breaks').insert({
          time_entry_id: entry.id,
          start_at: breakStart,
          end_at: breakEnd,
        });
        if (breakErr) throw breakErr;
      }

      // Today (dayOffset === 0): leave Mahmoud ready to clock in manually,
      // and clock in Sarah & Omar live so the Realtime Dashboard Board shows active staff!
      if (dayOffset === 0 && (empIndex === 1 || empIndex === 2)) {
        const twoHoursAgo = new Date(Date.now() - (2 + empIndex) * 3600000).toISOString();
        const { data: liveEntry, error: liveErr } = await supabaseAdmin
          .from('time_entries')
          .insert({
            user_id: empId,
            shift_id: shift.id,
            clock_in: twoHoursAgo,
            clock_out: null,
            status: 'pending',
          })
          .select('id')
          .single<{ id: string }>();

        if (liveErr) throw liveErr;
        entriesCount++;

        // Put Omar currently on an active break
        if (empIndex === 2) {
          const tenMinsAgo = new Date(Date.now() - 10 * 60000).toISOString();
          await supabaseAdmin.from('breaks').insert({
            time_entry_id: liveEntry.id,
            start_at: tenMinsAgo,
            end_at: null,
          });
        }
      }
    }
  }

  console.log(`Seed complete! Created ${shiftsCount} shifts and ${entriesCount} time entries.`);
  console.log('\nTest Credentials:');
  console.log('  Admin   : admin@orderking.dev / Admin123!');
  console.log('  Employee: employee@orderking.dev / Employee123!');
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
