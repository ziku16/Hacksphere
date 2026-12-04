import type { VolunteerShiftPlan, CampShiftRequirement, ShiftSchedule, DoctorShiftCoverage, ExtractedFact } from '@contracts/types';

/**
 * Volunteer Shifts Planning Module
 * Deterministic calculations for volunteer shifts, doctor coverage
 */
export function planShifts(facts: ExtractedFact[], camps: any[]): VolunteerShiftPlan {
  const volunteerFacts = facts.filter(f => f.type === 'volunteer_info' && !f.isStale && !f.isConflicting);
  const medicalFacts = facts.filter(f => f.type === 'medical_info' && !f.isStale && !f.isConflicting);

  // Total volunteers
  let totalVolunteers = 24;
  for (const fact of volunteerFacts) {
    const data = fact.data as Record<string, any>;
    if (data.totalVolunteers || data.volunteers) {
      totalVolunteers = data.totalVolunteers || data.volunteers;
    }
  }

  // Max hours per day
  const maxHoursPerDay = 8;

  // Camp shift requirements
  const campShiftRequirements: CampShiftRequirement[] = camps.map(camp => ({
    campId: camp.id,
    campName: camp.name,
    volunteersPerShift: 4, // Minimum per shift per camp
    shiftsPerDay: 2,
    hoursPerShift: 6,
    operatingHours: { start: '08:00', end: '20:00' },
  }));

  // Generate shift schedule for 5 days
  const shifts: ShiftSchedule[] = [];
  const days = 5;

  for (let day = 1; day <= days; day++) {
    const date = `2026-11-${19 + day}`;

    for (const campReq of campShiftRequirements) {
      for (let shiftNumber = 1; shiftNumber <= campReq.shiftsPerDay; shiftNumber++) {
        const startHour = shiftNumber === 1 ? 8 : 14;
        const endHour = startHour + campReq.hoursPerShift;

        shifts.push({
          day,
          date,
          campId: campReq.campId,
          shiftNumber,
          startTime: `${startHour.toString().padStart(2, '0')}:00`,
          endTime: `${endHour.toString().padStart(2, '0')}:00`,
          assignedVolunteers: campReq.volunteersPerShift,
          requiredVolunteers: campReq.volunteersPerShift,
        });
      }
    }
  }

  // Doctor coverage (Dr Sana until 6pm)
  const doctorCoverage: DoctorShiftCoverage[] = [];
  const doctors: { name: string; availableUntil: string }[] = [];

  for (const fact of medicalFacts) {
    const data = fact.data as Record<string, any>;
    if (data.doctor) {
      doctors.push({
        name: data.doctor,
        availableUntil: data.availableUntil || '18:00',
      });
    }
  }

  if (doctors.length === 0) {
    doctors.push({ name: 'Dr Sana', availableUntil: '18:00' });
  }

  for (let day = 1; day <= days; day++) {
    const date = `2026-11-${19 + day}`;

    for (const doctor of doctors) {
      for (const camp of camps) {
        doctorCoverage.push({
          day,
          date,
          doctorName: doctor.name,
          campId: camp.id,
          startTime: '08:00',
          endTime: doctor.availableUntil,
        });
      }
    }
  }

  // Check volunteer availability
  const totalShiftsPerDay = campShiftRequirements.length * 2; // 2 shifts per camp
  const volunteersNeededPerDay = totalShiftsPerDay * 4; // 4 per shift
  const volunteerHoursPerDay = volunteersNeededPerDay * 6; // 6 hours per shift
  const maxVolunteerHoursPerDay = totalVolunteers * maxHoursPerDay;

  const constraints: string[] = [
    `Total volunteers: ${totalVolunteers}`,
    `Max hours per volunteer per day: ${maxHoursPerDay}`,
    `Camps operate 8am-8pm in two 6-hour shifts`,
    `Each camp needs at least 4 volunteers per shift`,
    `Total shifts per day: ${totalShiftsPerDay}`,
    `Volunteers needed per day: ${volunteersNeededPerDay} (${volunteerHoursPerDay} hours)`,
    `Max volunteer hours available per day: ${maxVolunteerHoursPerDay}`,
    `Doctor coverage: ${doctors.map(d => `${d.name} until ${d.availableUntil}`).join(', ')}`,
  ];

  if (volunteerHoursPerDay > maxVolunteerHoursPerDay) {
    constraints.push(`WARNING: Volunteer hours needed (${volunteerHoursPerDay}) exceeds available (${maxVolunteerHoursPerDay})`);
  }

  return {
    totalVolunteers,
    maxHoursPerDay,
    camps: campShiftRequirements,
    shifts,
    doctorCoverage,
    constraints,
  };
}