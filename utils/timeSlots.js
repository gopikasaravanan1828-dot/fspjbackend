export const timeToMinutes = (hhmm) => {
  const [hours, minutes] = hhmm.split(':').map(Number);
  return hours * 60 + minutes;
};

export const minutesToTime = (totalMinutes) => {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
};

export const formatTime12h = (hhmm) => {
  if (!hhmm) return '';
  const [h, m] = hhmm.split(':').map(Number);
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${period}`;
};

export const generateTimeSlots = (startTime, endTime, slotDuration, breakDuration = 0) => {
  const startMin = timeToMinutes(startTime);
  const endMin = timeToMinutes(endTime);

  if (isNaN(startMin) || isNaN(endMin) || startMin >= endMin) {
    throw new Error('End time must be after start time');
  }
  if (!slotDuration || slotDuration < 5) {
    throw new Error('Slot duration must be at least 5 minutes');
  }
  if (breakDuration < 0) {
    throw new Error('Break duration cannot be negative');
  }

  const slots = [];
  let cursor = startMin;

  while (cursor + slotDuration <= endMin) {
    const slotEnd = cursor + slotDuration;
    slots.push({
      startTime: minutesToTime(cursor),
      endTime: minutesToTime(slotEnd),
      bookedCount: 0,
      isBooked: false,
      bookingIds: [],
    });
    cursor = slotEnd + breakDuration;
  }

  if (slots.length === 0) {
    throw new Error('No slots can be generated within the given time range and duration');
  }

  return slots;
};

export const generateBookingCode = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `BK-${y}${m}${d}-${rand}`;
};
