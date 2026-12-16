import React from 'react';
import { Smartphone, Wallet, CreditCard } from 'lucide-react';

export const ORANGE_MONEY_LOGO_PATH = '/assets/aistudio/IMG_539d528e-d1a4-4c89-998f-0a86d47512aa_a0e1595c.png';
export const MPESA_LOGO_PATH = '/assets/aistudio/IMG_fd09ada4-7b1a-4f4c-8ef5-400716a7bbb8_8ded92c5.png';
export const AIRTEL_MONEY_LOGO_PATH = '/assets/aistudio/IMG_8275341f-9c27-4565-b748-be219c963ad7_3be365df.png';
export const CASH_WALLET_LOGO_PATH = '/assets/aistudio/IMG-20261216-WA8171_586909a3.jpg';

interface PaymentLogoProps {
  operator: 'Orange Money' | 'M-Pesa' | 'Airtel Money' | 'Cash' | string;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

export const PaymentLogo: React.FC<PaymentLogoProps> = ({ operator, className = 'w-6 h-6', size = 'md' }) => {
  const sizeClasses = size === 'sm' ? 'w-5 h-5' : size === 'lg' ? 'w-10 h-10' : 'w-7 h-7';

  if (operator === 'Orange Money') {
    return (
      <img
        src={ORANGE_MONEY_LOGO_PATH}
        alt="Orange Money"
        className={`${sizeClasses} ${className} object-contain rounded-md bg-white p-0.5 border border-orange-200 shrink-0`}
      />
    );
  }

  if (operator === 'M-Pesa') {
    return (
      <img
        src={MPESA_LOGO_PATH}
        alt="M-Pesa"
        className={`${sizeClasses} ${className} object-contain rounded-md bg-white p-0.5 border border-red-200 shrink-0`}
      />
    );
  }

  if (operator === 'Airtel Money') {
    return (
      <img
        src={AIRTEL_MONEY_LOGO_PATH}
        alt="Airtel Money"
        className={`${sizeClasses} ${className} object-contain rounded-md bg-white p-0.5 border border-yellow-300 shrink-0`}
      />
    );
  }

  if (operator === 'Cash' || operator === 'Wallet' || operator === 'Espèces') {
    return (
      <img
        src={CASH_WALLET_LOGO_PATH}
        alt="Cash Wallet"
        className={`${sizeClasses} ${className} object-cover rounded-md border border-cyan-300 shadow-sm`}
      />
    );
  }

  return <Smartphone className={`${sizeClasses} ${className}`} />;
};
