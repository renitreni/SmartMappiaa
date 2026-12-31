// NOT WIRED UP YET — the second half of the reset flow. See the blocker note
// in ForgotPasswordScreen.jsx before wiring either of them.
//
// `onSubmit` completes the API-owned recovery ticket.
// while the RECOVERY session from the emailed link is active. Rendering this
// screen without that session lets someone submit a new password that silently
// applies to nobody (or, worse, to whoever happens to be signed in on the
// device). Gate the route on the recovery session, not on the URL alone.
//
// The rule below (8+, letters and digits) is STRICTER than the rest of the app:
// backend/lib/validate.js enforces 8 with no character-class requirement, and
// ProfilePage.jsx enforces only 6. Pick one before shipping this, or the same
// password will be accepted in one place and rejected in another.
import { useState } from 'react';
import AuthMobileLayout from '../AuthMobileLayout';
import AuthInput from '../AuthInput';
import AuthButton from '../AuthButton';
import { LockIcon, LockOpenIcon, InfoIcon, ArrowRightIcon } from '../icons';
import { getPasswordValidationError, MIN_PASSWORD_LENGTH } from '../../../lib/passwordValidation';
import { tr } from '../../../../lib/i18n.js';

export default function NewPasswordScreen({ onBack, onSubmit, serverError = null, busy = false }) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    // Shared rule, not a local regex. This screen used to require a letter AND
    // a digit, which is stricter than signup and than ProfilePage — the same
    // password was accepted in one place and rejected in another.
    const validationError = getPasswordValidationError(password);
    if (validationError) {
      setError(validationError);
      return;
    }
    if (password !== confirm) {
      setError(tr('Passwords don\'t match.'));
      return;
    }
    setError('');
    onSubmit(password);
  };

  return (
    <AuthMobileLayout onBack={onBack}>
      <h1 className="auth-title">{tr('New Password')}</h1>
      <p className="auth-subtitle">{tr('Create a strong password for your account')}</p>

      <form onSubmit={handleSubmit}>
        <AuthInput
          label={tr('New Password')}
          icon={<LockIcon />}
          type="password"
          placeholder="••••••••"
          value={password}
          onChange={setPassword}
          showToggle
        />
        <AuthInput
          label={tr('Confirm New Password')}
          icon={<LockOpenIcon />}
          type="password"
          placeholder="••••••••"
          value={confirm}
          onChange={setConfirm}
        />

        <div className="auth-info-box">
          <InfoIcon />
          <span>
            {error ||
              serverError ||
              tr('Password must be at least {MIN_PASSWORD_LENGTH} characters and include a number or special character.', { MIN_PASSWORD_LENGTH })}
          </span>
        </div>

        <AuthButton type="submit" icon={<ArrowRightIcon />} disabled={busy}>
          {busy ? tr('Updating…') : tr('Reset Password')}
        </AuthButton>

        <button type="button" className="auth-link-center auth-back-link" onClick={onBack}>
          {tr('Back to Login')}
        </button>
      </form>
    </AuthMobileLayout>
  );
}
