import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ConfirmButton } from './confirm-button';

describe('ConfirmButton', () => {
  it('renders the idle label and fires the confirm callback', () => {
    const onClick = vi.fn();
    render(<ConfirmButton state="idle" onClick={onClick} />);

    const button = screen.getByRole('button', { name: 'Confirm booking' });
    button.click();

    expect(onClick).toHaveBeenCalledTimes(1);
    expect(button).not.toHaveAttribute('aria-busy');
  });

  it('announces a pending state and blocks duplicate clicks', () => {
    const onClick = vi.fn();
    render(<ConfirmButton state="pending" onClick={onClick} />);

    const button = screen.getByRole('button', { name: /Confirming/ });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
  });

  it('shows success and error states', () => {
    const { rerender } = render(<ConfirmButton state="success" onClick={vi.fn()} />);
    expect(screen.getByRole('button', { name: /Confirmed/ })).toBeInTheDocument();

    rerender(<ConfirmButton state="error" onClick={vi.fn()} />);
    expect(screen.getByRole('button', { name: /Try again/ })).toBeInTheDocument();
  });
});
