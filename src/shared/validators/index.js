const { TIME_SLOT_IDS, PAYMENT_METHODS } = require('../constants');

function normalizePhone(phone) {
  if (typeof phone !== 'string') return '';
  return phone.replace(/[\s\-().]/g, '').trim();
}

function isValidDateString(dateStr) {
  if (typeof dateStr !== 'string') return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const date = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  return (
    date.getUTCFullYear() === y &&
    date.getUTCMonth() + 1 === m &&
    date.getUTCDate() === d
  );
}

function validateHallInput(input) {
  const errors = [];
  if (!input || typeof input !== 'object') {
    return { valid: false, errors: ['Hall data is required.'] };
  }
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (!name || name.length < 2) {
    errors.push('Hall name must be at least 2 characters.');
  }
  const capacity = Number(input.capacity);
  if (!Number.isInteger(capacity) || capacity <= 0 || capacity > 50000) {
    errors.push('Hall capacity must be a positive integer.');
  }
  const afternoonCharge = Number(input.afternoonCharge);
  if (!Number.isFinite(afternoonCharge) || afternoonCharge < 0) {
    errors.push('Afternoon charge must be a non-negative number.');
  }
  const eveningCharge = Number(input.eveningCharge);
  if (!Number.isFinite(eveningCharge) || eveningCharge < 0) {
    errors.push('Evening charge must be a non-negative number.');
  }
  return { valid: errors.length === 0, errors };
}

function validateCustomerInput(input) {
  const errors = [];
  if (!input || typeof input !== 'object') {
    return { valid: false, errors: ['Customer data is required.'] };
  }
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (!name || name.length < 2) {
    errors.push('Customer name is required (at least 2 characters).');
  }
  const phone = normalizePhone(input.phone || '');
  if (!phone || phone.length < 7 || phone.length > 20) {
    errors.push('Valid phone number is required (7 to 20 digits).');
  }
  return { valid: errors.length === 0, errors };
}

function validateBookingInput(input, hall = null, isEdit = false) {
  const errors = [];
  if (!input || typeof input !== 'object') {
    return { valid: false, errors: ['Booking data is required.'] };
  }

  const customerValidation = validateCustomerInput({
    name: input.customerName,
    phone: input.customerPhone,
  });
  if (!customerValidation.valid) {
    errors.push(...customerValidation.errors);
  }

  const eventType = typeof input.eventType === 'string' ? input.eventType.trim() : '';
  if (!eventType) {
    errors.push('Event type is required.');
  }

  if (!isValidDateString(input.eventDate)) {
    errors.push('Valid event date (YYYY-MM-DD) is required.');
  }

  if (!input.hallId || Number(input.hallId) <= 0) {
    errors.push('Hall selection is required.');
  }

  if (!TIME_SLOT_IDS.includes(input.timeSlot)) {
    errors.push('Time slot must be afternoon or evening.');
  }

  const guestCount = Number(input.guestCount);
  if (!Number.isInteger(guestCount) || guestCount <= 0) {
    errors.push('Guest count must be a positive integer.');
  }

  if (hall) {
    if (!hall.isActive) {
      errors.push(`Selected hall "${hall.name}" is currently disabled.`);
    }
    if (Number.isInteger(guestCount) && guestCount > hall.capacity) {
      errors.push(
        `Guest count (${guestCount}) exceeds ${hall.name} capacity (${hall.capacity}).`
      );
    }
  }

  const totalAmount = Number(input.totalAmount);
  if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
    errors.push('Total amount must be greater than zero.');
  }

  if (!isEdit) {
    const advancePayment = Number(input.advancePayment);
    if (!Number.isFinite(advancePayment) || advancePayment <= 0) {
      errors.push('Advance payment greater than zero is required to confirm a booking.');
    } else if (Number.isFinite(totalAmount) && advancePayment > totalAmount) {
      errors.push('Advance payment cannot exceed the total booking amount.');
    }
  }

  return { valid: errors.length === 0, errors };
}

function validatePaymentInput(input, remainingBalance, allowAdjustment = false) {
  const errors = [];
  if (!input || typeof input !== 'object') {
    return { valid: false, errors: ['Payment data is required.'] };
  }
  if (!input.bookingId) {
    errors.push('Booking reference is required.');
  }
  const amount = Number(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    errors.push('Payment amount must be greater than zero.');
  }
  if (
    !allowAdjustment &&
    Number.isFinite(amount) &&
    Number.isFinite(remainingBalance) &&
    amount > remainingBalance
  ) {
    errors.push(
      `Payment amount (${amount}) exceeds remaining balance (${remainingBalance}).`
    );
  }
  if (!input.method || !PAYMENT_METHODS.includes(input.method)) {
    errors.push('Valid payment method is required.');
  }
  return { valid: errors.length === 0, errors };
}

function validatePasswordStrength(password) {
  const errors = [];
  if (typeof password !== 'string' || password.length < 6) {
    errors.push('Password must be at least 6 characters long.');
  }
  return { valid: errors.length === 0, errors };
}

module.exports = {
  normalizePhone,
  isValidDateString,
  validateHallInput,
  validateCustomerInput,
  validateBookingInput,
  validatePaymentInput,
  validatePasswordStrength,
};
