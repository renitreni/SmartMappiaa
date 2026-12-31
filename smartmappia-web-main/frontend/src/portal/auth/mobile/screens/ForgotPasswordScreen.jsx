// mobile/screens/ForgotPasswordScreen.jsx
import { useState } from 'react';
import AuthMobileLayout from '../AuthMobileLayout';
import AuthInput from '../AuthInput';
import AuthButton from '../AuthButton';
import { MailIcon } from '../icons';
import { tr } from '../../../../lib/i18n.js';

export default function MobileForgotPasswordScreen({ onBack, onSubmit }) {
  const [email, setEmail] = useState('');

  return (
    <AuthMobileLayout onBack={onBack}>
      <h1 className="auth-title">{tr('Forgot password?')}</h1>
      <p className="auth-subtitle">
        {tr('Enter your email and we will send you a link to choose a new one.')}
      </p>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit(email);
        }}
      >
        <AuthInput
          id="email"
          label={tr('Email address')}
          icon={<MailIcon />}
          type="email"
          value={email}
          onChange={setEmail}
          autoComplete="username"
        />

        <AuthButton type="submit" icon={null}>
          {tr('Send reset link')}
        </AuthButton>
      </form>
    </AuthMobileLayout>
  );
}