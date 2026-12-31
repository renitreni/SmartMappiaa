import AuthMobileLayout from '../AuthMobileLayout';
import AuthButton from '../AuthButton';
import { MailFilledIcon } from '../icons';
import { tr } from '../../../../lib/i18n.js';

export default function MobileConfirmationSentScreen({ email, onGoToLogin }) {
  return (
    <AuthMobileLayout showBack={false}>
      <div className="auth-icon-header"><MailFilledIcon /></div>
      <h1 className="auth-title auth-title-center">{tr('Almost there')}</h1>
      <p className="auth-subtitle auth-subtitle-center">
        {tr('We sent a confirmation link to {strong}. Confirm it, then sign in to start using Smart Mappia.', { strong: <strong>{email}</strong> })}
      </p>
      <AuthButton type="button" icon={null} onClick={onGoToLogin}>{tr('Go to sign in')}</AuthButton>
    </AuthMobileLayout>
  );
}