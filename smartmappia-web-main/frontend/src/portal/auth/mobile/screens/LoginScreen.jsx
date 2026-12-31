import AuthMobileLayout from '../AuthMobileLayout';
import AuthInput from '../AuthInput';
import AuthButton from '../AuthButton';
import { LockIcon, EyeIcon, EyeOffIcon } from '../icons';
import { tr } from '../../../../lib/i18n.js';

export default function MobileLoginScreen({
  email, setEmail, password, setPassword,
  showPassword, setShowPassword,
  fieldErrors = {}, bannerError, busy, onSubmit, onGoToSignUp, onForgotPassword,
}) {
  return (
    <AuthMobileLayout showBack={false}>
      <h1 className="auth-title">{tr('Welcome Back')}</h1>
      <p className="auth-subtitle">{tr('Enter your credentials to access your account')}</p>

      {bannerError && (
        <div className="auth-field__error" style={{ marginBottom: 16 }}>{bannerError}</div>
      )}

      <form onSubmit={onSubmit} noValidate>
        <AuthInput
          id="email" label={tr('Email Address')} type="email"
          value={email} onChange={setEmail} autoComplete="username"
          error={fieldErrors.email}
        />
        <AuthInput
          id="password" label={tr('Password')} icon={<LockIcon />}
          type={showPassword ? 'text' : 'password'}
          value={password} onChange={setPassword} autoComplete="current-password"
          error={fieldErrors.password}
          rightAction={{
            icon: showPassword ? <EyeOffIcon /> : <EyeIcon />,
            label: showPassword ? tr('Hide password') : tr('Show password'),
            onClick: () => setShowPassword((v) => !v),
          }}
        />
        {onForgotPassword && (
          <button type="button" className="auth-link-center" onClick={onForgotPassword}>
            {tr('Forgot password?')}
          </button>
        )}

        <AuthButton type="submit" icon={null} disabled={busy}>
          {busy ? tr('Signing in…') : tr('Sign In')}
        </AuthButton>
      </form>

      <p className="auth-switch">
        {tr('Don\'t have an account?')}{' '}
        <button type="button" className="auth-switch__link" onClick={onGoToSignUp}>{tr('Sign Up')}</button>
      </p>
    </AuthMobileLayout>
  );
}