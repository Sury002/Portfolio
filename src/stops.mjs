// Every place the camera rests. `section` is the id of the copy shown there.
//
// Fixed shots give a camera position and target. Device shots give the area of the
// screen to frame, in the units of SCREENS below (not image pixels), and the camera works out the rest.
//   focus    [x, y, width, height] of the feature
//   wide     share of the view's height the whole screen fills; nearly square on, so its text can be read
//   span     scroll distance to the next stop, in viewport heights
export const SCREENS = {
  'ag-overview': {width: 2160, height: 1350},
  'ag-projects': {width: 2160, height: 1350},
  'ag-biometric': {width: 2160, height: 1350},
  'ag-planning': {width: 2160, height: 1350},
  'ag-timesheet': {width: 2160, height: 1350},
  'ag-performance': {width: 2160, height: 1350},
  'ag-invoices': {width: 2160, height: 1350},
  'ag-studio': {width: 2160, height: 1350},
  payroll: {width: 1160, height: 725},
  'payroll-approve': {width: 1160, height: 725},
  'payroll-payslips': {width: 1160, height: 725},
  'payroll-bank': {width: 1160, height: 725},
  'payroll-cycle': {width: 1160, height: 725},
  'apk-timesheet': {width: 824, height: 1780},
  'apk-entry': {width: 824, height: 1780},
  'apk-bills': {width: 824, height: 1780},
};

export const STOPS = [
  {section: 'intro', span: 2.35},
  {section: 'experience', span: 1.7},
  {section: 'stack', span: 2.1},

  {section: 'work', device: 'laptop', screen: 'ag-projects', wide: .72, yaw: -.09, pitch: .03, span: 1.05},
  {section: 'work', device: 'laptop', screen: 'ag-overview', wide: .78, yaw: .035, pitch: .015, span: .85},
  {section: 'work', device: 'laptop', screen: 'ag-planning', wide: .78, yaw: -.035, pitch: .015, span: .85},
  {section: 'work', device: 'laptop', screen: 'ag-timesheet', wide: .78, yaw: .035, pitch: .015, span: .85},
  {section: 'work', device: 'laptop', screen: 'ag-biometric', wide: .78, yaw: -.035, pitch: .015, span: .85},
  {section: 'work', device: 'laptop', screen: 'ag-performance', wide: .78, yaw: .035, pitch: .015, span: .85},
  {section: 'work', device: 'laptop', screen: 'ag-invoices', wide: .78, yaw: -.035, pitch: .015, span: .85},
  {section: 'work', device: 'laptop', screen: 'ag-studio', wide: .78, yaw: .035, pitch: .015, span: 1.5},

  {section: 'payroll', device: 'laptop', screen: 'payroll', wide: .72, yaw: .09, pitch: .03, span: 1.05},
  {section: 'payroll', device: 'laptop', screen: 'payroll-cycle', wide: .78, yaw: -.035, pitch: .015, span: .85},
  {section: 'payroll', device: 'laptop', screen: 'payroll-approve', focus: [220, 202, 440, 376], yaw: .07, pitch: .02, span: .95},
  {section: 'payroll', device: 'laptop', screen: 'payroll-payslips', wide: .78, yaw: -.035, pitch: .015, span: .85},
  {section: 'payroll', device: 'laptop', screen: 'payroll-bank', wide: .78, yaw: .035, pitch: .015, span: 2.6},

  {section: 'ag-mobile', device: 'phone', screen: 'apk-timesheet', yaw: .42, pitch: .1, span: 1.2},
  {section: 'ag-mobile', device: 'phone', screen: 'apk-timesheet', focus: [14, 528, 796, 846], yaw: -.18, pitch: .05, span: 1.1},
  {section: 'ag-mobile', device: 'phone', screen: 'apk-entry', focus: [30, 905, 764, 592], yaw: .2, pitch: .05, span: 1.1},
  {section: 'ag-mobile', device: 'phone', screen: 'apk-bills', focus: [32, 616, 760, 684], yaw: -.2, pitch: .05, scan: true, span: 1.25},
  {section: 'ag-mobile', device: 'phone', screen: 'apk-bills', focus: [32, 262, 760, 322], yaw: .2, pitch: .08, span: 1.9},

  {section: 'lab', span: 1.6},
  {section: 'education', span: 1.5},
  {section: 'contact', span: 0},
];
export const stopIndex = id => STOPS.findIndex(s => s.section === id);
export const lastIndex = id => STOPS.findLastIndex(s => s.section === id);

export const clamp = (n, a = 0, b = 1) => Math.min(b, Math.max(a, n));
export const mix = (a, b, t) => a + (b - a) * t;
export function smooth(a, b, v) {
  const n = clamp((v - a) / (b - a));
  return n * n * (3 - 2 * n);
}
// Steeper than smoothstep in the middle and flatter at both ends.
export function glide(a, b, v) {
  const n = clamp((v - a) / (b - a));
  return n * n * n * (n * (n * 6 - 15) + 10);
}
