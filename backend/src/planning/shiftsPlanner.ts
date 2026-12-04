import type { VolunteerShiftPlan, CampShiftRequirement, ShiftSchedule, DoctorShiftCoverage, ExtractedFact } from '../contracts';
import { dateForDay, getOperationWindow } from './dateUtils';

/**
 * Volunteer Shifts Planning Module
 * Deterministic calculations for volunteer shifts, doctor coverage
 */
export function planShifts(facts: ExtractedFact[], camps: any[]): VolunteerShiftPlan {
  const volunteerFacts = facts.filter(f => f.type === 'volunteer_info' && !f.isStale && !f.isConflicting);
  const medicalFacts = facts.filter(f => f.type === 'medical_info' && !f.isStale && !f.isConflicting);

  // Total volunteers
  let totalVolunteers = 0;
  for (const fact of volunteerFacts) {
    const data = fact.data as Record<string, any>;
    if (data.totalVolunteers || data.volunteers) {
      totalVolunteers = data.totalVolunteers || data.volunteers;
    }
  }

  let maxHoursPerDay = 0;
  for (const fact of volunteerFacts) {
    const value = Number((fact.data as Record<string, any>).maxHoursPerDay);
    if (Number.isFinite(value) && value >= 0) maxHoursPerDay = value;
  }

  // Camp shift requirements
  const campShiftRequirements: CampShiftRequirement[] = camps.map(camp => ({
    campId: camp.id,
    campName: camp.name,
    volunteersPerShift: getVolunteerValue(volunteerFacts, 'volunteersPerShift'),
    shiftsPerDay: getVolunteerValue(volunteerFacts, 'shiftsPerDay'),
    hoursPerShift: getVolunteerValue(volunteerFacts, 'hoursPerShift'),
    operatingHours: getOperatingHours(volunteerFacts),
  }));

  // Generate shift schedule for 5 days
  const shifts: ShiftSchedule[] = [];
  const { startDate, days } = getOperationWindow(facts);

  for (let day = 1; day <= days; day++) {
    const date = dateForDay(startDate, day - 1);

    for (const campReq of campShiftRequirements) {
      for (let shiftNumber = 1; shiftNumber <= campReq.shiftsPerDay; shiftNumber++) {
        const startTime = shiftStartTime(campReq.operatingHours.start, campReq.hoursPerShift, shiftNumber - 1);
        const endTime = shiftStartTime(campReq.operatingHours.start, campReq.hoursPerShift, shiftNumber);

        shifts.push({
          day,
          date,
          campId: campReq.campId,
          shiftNumber,
          startTime,
          endTime,
          assignedVolunteers: campReq.volunteersPerShift,
          requiredVolunteers: campReq.volunteersPerShift,
        });
      }
    }
  }

  // Doctor coverage from medical facts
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


  for (let day = 1; day <= days; day++) {
    const date = dateForDay(startDate, day - 1);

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
  const totalShiftsPerDay = campShiftRequirements.reduce((sum, camp) => sum + camp.shiftsPerDay, 0);
  const volunteersNeededPerDay = campShiftRequirements.reduce((sum, camp) => sum + camp.shiftsPerDay * camp.volunteersPerShift, 0);
  const volunteerHoursPerDay = campShiftRequirements.reduce((sum, camp) => sum + camp.shiftsPerDay * camp.volunteersPerShift * camp.hoursPerShift, 0);
  const maxVolunteerHoursPerDay = totalVolunteers * maxHoursPerDay;

  const constraints: string[] = [
    `Total volunteers: ${totalVolunteers}`,
    `Max hours per volunteer per day: ${maxHoursPerDay}`,
    `Total shifts per day: ${totalShiftsPerDay}`,
    `Volunteers needed per day: ${volunteersNeededPerDay} (${volunteerHoursPerDay} hours)`,
    `Max volunteer hours available per day: ${maxVolunteerHoursPerDay}`,
  ];
  if (doctors.length > 0) constraints.push(`Doctor coverage: ${doctors.map(d => `${d.name} until ${d.availableUntil}`).join(', ')}`);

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

function shiftStartTime(start: string, hoursPerShift: number, shiftIndex: number): string {
  const match = /^(\d{1,2}):(\d{2})$/.exec(start);
  if (!match || !Number.isFinite(hoursPerShift) || hoursPerShift < 0) return '';
  const minutes = Number(match[1]) * 60 + Number(match[2]) + shiftIndex * hoursPerShift * 60;
  const hour = Math.floor(minutes / 60) % 24;
  const minute = minutes % 60;
  return `${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}`;
}

function getVolunteerValue(facts: ExtractedFact[], key: string): number {
  for (const fact of facts) {
    const value = Number((fact.data as Record<string, any>)[key]);
    if (Number.isFinite(value) && value >= 0) return value;
  }
  return 0;
}

function getOperatingHours(facts: ExtractedFact[]): { start: string; end: string } {
  for (const fact of facts) {
    const hours = (fact.data as Record<string, any>).operatingHours;
    if (hours?.start && hours?.end) return { start: String(hours.start), end: String(hours.end) };
  }
  return { start: '', end: '' };
}
