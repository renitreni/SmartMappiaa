import ControlLayout from '../components/ControlLayout';
import { ADMIN_NAV } from './adminNavigation';

const groups = {
  Workspace: ['overview', 'reports'],
  Operations: ['bookings', 'drivers', 'restaurant', 'food', 'shop'],
  Administration: ['accounts', 'admins', 'errors', 'settings'],
};

export default function AdminLayout(props) {
  return <ControlLayout {...props} pages={ADMIN_NAV} groups={groups} portal="Admin"
    brand="Control center" profileLabel="Administrator" />;
}
