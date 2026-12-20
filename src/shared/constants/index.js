const TIME_SLOTS = {
  AFTERNOON: {
    id: 'afternoon',
    label: 'Afternoon',
    timeRange: '12:00 PM – 4:00 PM',
    startTime: '12:00',
    endTime: '16:00',
  },
  EVENING: {
    id: 'evening',
    label: 'Evening',
    timeRange: '6:00 PM – 10:00 PM',
    startTime: '18:00',
    endTime: '22:00',
  },
};

const TIME_SLOT_IDS = ['afternoon', 'evening'];

const BOOKING_STATUS = {
  CONFIRMED: 'confirmed',
  CANCELLED: 'cancelled',
};

const PAYMENT_METHODS = [
  'Cash',
  'Bank Transfer',
  'Card',
  'Cheque',
  'Online Wallet',
];

const PAYMENT_TYPES = {
  ADVANCE: 'advance',
  PARTIAL: 'partial',
  FINAL: 'final',
  ADJUSTMENT: 'adjustment',
  REFUND: 'refund',
};

const EVENT_TYPES = [
  'Wedding / Barat',
  'Walima',
  'Mehndi / Mayo',
  'Engagement',
  'Birthday Party',
  'Corporate Event',
  'Conference / Seminar',
  'Family Gathering',
  'Other',
];

const RECEIPT_TYPES = {
  BOOKING_CONFIRMATION: 'booking_confirmation',
  PAYMENT: 'payment',
  STATEMENT: 'statement',
};

const DEFAULT_HALLS = [
  {
    name: 'Hall 1 (Grand Hall)',
    code: 'HALL-1',
    capacity: 300,
    afternoonCharge: 85000,
    eveningCharge: 110000,
    isActive: true,
    description: 'Main grand banquet hall with 300-guest capacity.',
  },
  {
    name: 'Hall 2 (Executive Hall)',
    code: 'HALL-2',
    capacity: 150,
    afternoonCharge: 50000,
    eveningCharge: 65000,
    isActive: true,
    description: 'Intimate executive event hall with 150-guest capacity.',
  },
];

const DEFAULT_SETTINGS = {
  businessName: 'Royal Event Halls',
  businessAddress: 'Main Boulevard, City Center',
  contactNumber: '+92-300-0000000',
  currency: 'PKR',
  receiptFooter: 'Thank you for choosing us. Please bring this receipt on event day.',
  afternoonStart: '12:00 PM',
  afternoonEnd: '4:00 PM',
  eveningStart: '6:00 PM',
  eveningEnd: '10:00 PM',
  requireAdvanceGreaterThanZero: true,
  defaultRememberSession: false,
};

const LICENSE_STATUS = {
  TRIAL: 'trial',
  ACTIVE: 'active',
  EXPIRING_SOON: 'expiring_soon',
  EXPIRED: 'expired',
  INVALID: 'invalid',
};

const TRIAL_DAYS = 14;
const EXPIRY_WARNING_DAYS = 15;

module.exports = {
  TIME_SLOTS,
  TIME_SLOT_IDS,
  BOOKING_STATUS,
  PAYMENT_METHODS,
  PAYMENT_TYPES,
  EVENT_TYPES,
  RECEIPT_TYPES,
  DEFAULT_HALLS,
  DEFAULT_SETTINGS,
  LICENSE_STATUS,
  TRIAL_DAYS,
  EXPIRY_WARNING_DAYS,
};
