import { useEffect, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import QRCode from 'qrcode';
import { QR_SIZES, type CardCategoryTemplate, type PassEffect, type PassPattern, type QrFrame, type QrSize } from '@/components/loyalty/cardTemplates';

type PassConfig = {
  background_image_url?: string | null;
  logo_url?: string | null;
  show_qr?: boolean;
  showQr?: boolean;
  stamp_style?: 'circles' | 'squares' | 'stars' | 'hearts';
  rewardName?: string;
  discountPercent?: number;
  discountPointsThreshold?: number;
  back_title?: string;
  back_message?: string;
  qr_size?: QrSize;
  qr_frame?: QrFrame;
};

export type PassMessage = { id: string; icon: string; title: string; text?: string | null };

type PassCard = {
  establishmentName: string;
  logoUrl?: string | null;
  points?: number;
  stampsBalance?: number;
  stampGoal?: number;
  stampRewardName?: string | null;
  rewardName?: string | null;
  rewardPointsRequired?: number;
  discountPercent?: number;
  discountExpiresAt?: string | null;
  customerName?: string;
  loyaltyNumber?: string;
  cardUrl?: string;
  raffleTitle?: string | null;
  rafflePrize?: string | null;
  raffleStartsAt?: string | null;
  customerTierName?: string | null;
};

const label = (color: string): CSSProperties => ({
  fontSize: '2.3cqw',
  fontWeight: 800,
  letterSpacing: '.16em',
  textTransform: 'uppercase',
  color,
  whiteSpace: 'nowrap',
});

function patternLayer(pattern: PassPattern, accent: string): CSSProperties {
  const a = `${accent}38`;
  switch (pattern) {
    case 'dots':
      return { backgroundImage: `radial-gradient(${a} 0.45cqw, transparent 0.6cqw)`, backgroundSize: '4.6cqw 4.6cqw' };
    case 'grid':
      return { backgroundImage: `linear-gradient(${a} 1px, transparent 1px), linear-gradient(90deg, ${a} 1px, transparent 1px)`, backgroundSize: '7cqw 7cqw' };
    case 'rays':
      return { backgroundImage: `repeating-conic-gradient(from 0deg at 88% 10%, ${a} 0deg 5deg, transparent 5deg 13deg)` };
    case 'rings':
      return { backgroundImage: `repeating-radial-gradient(circle at 88% 12%, transparent 0 3.4cqw, ${a} 3.4cqw 3.7cqw)` };
    case 'zellige':
      return { backgroundImage: `repeating-conic-gradient(from 45deg, ${a} 0 25%, transparent 0 50%)`, backgroundSize: '6cqw 6cqw' };
    case 'waves': {
      const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='120' height='28'><path d='M0 14 Q30 2 60 14 T120 14' fill='none' stroke='${accent}' stroke-opacity='.4' stroke-width='1.6'/></svg>`;
      return { backgroundImage: `url("data:image/svg+xml,${encodeURIComponent(svg)}")`, backgroundSize: '26cqw 6cqw' };
    }
    default:
      return {};
  }
}

function effectLayer(effect: PassEffect, accent: string): CSSProperties {
  const rise = 'linear-gradient(180deg, transparent 10%, #000 88%)';
  const tiles = (image: string, size: string): CSSProperties => ({ backgroundImage: image, backgroundSize: size, maskImage: rise, WebkitMaskImage: rise });
  switch (effect) {
    case 'halo':
      return { background: `radial-gradient(90% 60% at 50% 104%, ${accent}B0, ${accent}38 45%, transparent 72%)` };
    case 'neon':
      return { background: `linear-gradient(0deg, ${accent} 0, ${accent} 1.1cqw, ${accent}80 2.2cqw, ${accent}2E 14cqw, transparent 48cqw)` };
    case 'aurore':
      return { background: `radial-gradient(70% 48% at 8% 100%, ${accent}99, transparent 70%), radial-gradient(75% 55% at 96% 96%, #A779FFA6, transparent 70%), radial-gradient(55% 30% at 52% 104%, #FF6FC880, transparent 70%)` };
    case 'faisceaux':
      return { maskImage: 'linear-gradient(180deg, transparent, #000 45%)', WebkitMaskImage: 'linear-gradient(180deg, transparent, #000 45%)', background: `conic-gradient(from -38deg at 12% 108%, transparent 0 22deg, ${accent}55 30deg, transparent 40deg), conic-gradient(from -22deg at 88% 108%, transparent 0 4deg, ${accent}55 14deg, transparent 24deg), radial-gradient(80% 22% at 50% 102%, ${accent}66, transparent 75%)` };
    case 'damier':
      return tiles(`repeating-conic-gradient(${accent}52 0 25%, transparent 0 50%)`, '13cqw 13cqw');
    case 'zellige':
      return tiles(`repeating-conic-gradient(from 45deg, ${accent}59 0 25%, transparent 0 50%), repeating-conic-gradient(${accent}33 0 25%, transparent 0 50%)`, '10cqw 10cqw, 20cqw 20cqw');
    case 'losanges':
      return tiles(`repeating-linear-gradient(45deg, ${accent}66 0 1px, transparent 1px 7cqw), repeating-linear-gradient(-45deg, ${accent}66 0 1px, transparent 1px 7cqw)`, 'auto');
  }
}

/**
 * Wallet-style loyalty pass (Apple/Google Wallet look). Three layouts:
 * - band: header, photo band carrying the main value, fields, QR
 * - top: header, main value, photo band, fields, QR
 * - immersive: the photo (or pattern art) fills the whole card
 */
export function WalletPassCard({
  template,
  config,
  card,
  mode,
  side = 'front',
  cardWidth,
  onInviteFriend,
  messages = [],
}: {
  template: CardCategoryTemplate;
  config: PassConfig;
  card: PassCard;
  mode: 'STAMP' | 'DISCOUNT' | 'POINTS';
  side?: 'front' | 'back';
  cardWidth?: string;
  onInviteFriend?: () => void;
  /** Wallet-style message zone next to the QR code; several messages take turns. */
  messages?: PassMessage[];
}) {
  const [messageIndex, setMessageIndex] = useState(0);
  useEffect(() => {
    setMessageIndex(0);
    if (messages.length < 2) return;
    const timer = window.setInterval(() => setMessageIndex(index => (index + 1) % messages.length), 5000);
    return () => window.clearInterval(timer);
  }, [messages.length]);
  const showQr = Boolean(config.show_qr || config.showQr);
  const [qr, setQr] = useState('');

  useEffect(() => {
    if (!showQr || side !== 'front' || !card.cardUrl) {
      setQr('');
      return;
    }
    let active = true;
    void QRCode.toDataURL(card.cardUrl, { width: 512, margin: 2, errorCorrectionLevel: 'M', color: { dark: '#000000', light: '#FFFFFF' } })
      .then(value => { if (active) setQr(value); })
      .catch(() => { if (active) setQr(''); });
    return () => { active = false; };
  }, [card.cardUrl, showQr, side]);

  const { accent, background, backgroundEnd, layout, pattern } = template;
  const photo = config.background_image_url || null;
  const immersive = layout === 'immersive';
  // On an immersive photo the text sits on a dark veil, so it is always light.
  const text = immersive && photo ? '#FFFFFF' : template.text;
  const muted = `${text}A6`;
  const faint = `${text}2E`;
  const logoUrl = config.logo_url || card.logoUrl || null;
  const goal = Math.max(1, Math.min(12, Number(card.stampGoal ?? 10)));
  const stamps = Math.max(0, Math.min(goal, Number(card.stampsBalance ?? 0)));
  const points = Math.max(0, Number(card.points ?? 0));
  const discount = Math.max(0, Number(card.discountPercent ?? config.discountPercent ?? 10));
  const threshold = Number(config.discountPointsThreshold ?? 1000);
  const rewardName = mode === 'STAMP'
    ? card.stampRewardName || config.rewardName || 'Cadeau fidélité'
    : card.rewardName || config.rewardName || 'Récompense fidélité';
  const target = mode === 'STAMP' ? goal : mode === 'DISCOUNT' ? threshold : card.rewardPointsRequired ?? null;
  const current = mode === 'STAMP' ? stamps : points;
  const progress = target && target > 0 ? Math.min(1, current / target) : 0;
  const reached = Boolean(target && current >= target);
  const chosenQrWidth = QR_SIZES.find(size => size.id === config.qr_size)?.width ?? 25;
  // Alone and centred, the code is drawn larger for the scanner; less so when stamps or a raffle take the room.
  const crowded = Boolean(card.raffleTitle);
  const qrWidth = messages.length ? chosenQrWidth : Math.max(chosenQrWidth, crowded ? 30 : 36);
  const qrFrame = config.qr_frame ?? 'white';

  const shell: CSSProperties = {
    width: cardWidth ?? 'min(90vw, 400px)',
    maxWidth: '100%',
    minWidth: 0,
    aspectRatio: '2 / 3',
    position: 'relative',
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
    borderRadius: '5.5%',
    background: `linear-gradient(160deg, ${background} 0%, ${backgroundEnd} 100%)`,
    color: text,
    boxSizing: 'border-box',
    boxShadow: '0 1px 0 rgba(255,255,255,.18) inset, 0 30px 70px rgba(0,0,0,.42), 0 8px 18px rgba(0,0,0,.22)',
    fontFamily: 'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    containerType: 'inline-size',
    isolation: 'isolate',
  };

  /** Photo, or abstract art in the template colors when there is no photo. */
  const art = (veil: string): ReactNode => (
    <>
      {photo ? (
        <div style={{ position: 'absolute', inset: 0, backgroundImage: `url("${photo}")`, backgroundSize: 'cover', backgroundPosition: 'center' }} />
      ) : (
        <div style={{ position: 'absolute', inset: 0, background: `radial-gradient(75% 90% at 88% 12%, ${accent}55, transparent 62%), linear-gradient(125deg, ${backgroundEnd}, ${background})` }}>
          <div style={{ position: 'absolute', inset: 0, ...patternLayer(pattern, accent) }} />
        </div>
      )}
      <div style={{ position: 'absolute', inset: 0, background: veil }} />
    </>
  );

  if (side === 'back') {
    return (
      <div style={shell}>
        <div style={{ position: 'absolute', inset: 0, ...patternLayer(pattern, accent), opacity: .6 }} />
        <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', padding: '9cqw', textAlign: 'center', boxSizing: 'border-box' }}>
          <div>
            <div style={{ ...label(accent), whiteSpace: 'normal' }}>{config.back_title || 'Merci pour votre fidélité !'}</div>
            <div style={{ marginTop: '3cqw', fontSize: '4cqw', lineHeight: 1.55, color: muted }}>{config.back_message || 'À très bientôt !'}</div>
          </div>
        </div>
      </div>
    );
  }

  const mainValue = mode === 'STAMP'
    ? <>{stamps}<span style={{ fontSize: '7cqw', opacity: .7 }}> / {goal}</span></>
    : mode === 'DISCOUNT' && reached
      ? <>-{discount}%</>
      : <>{points.toLocaleString('fr-FR')}</>;
  const mainLabel = mode === 'STAMP' ? 'Tampons' : mode === 'DISCOUNT' && reached ? 'Réduction disponible' : 'Points';

  // Drawn above the background and under the text and the QR code.
  const bottomEffect = template.effect
    ? <div aria-hidden style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '52%', zIndex: -1, pointerEvents: 'none', ...effectLayer(template.effect, accent) }} />
    : null;

  const header = (
    <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '3cqw', padding: '5cqw 5.5cqw 4cqw' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '3cqw', minWidth: 0 }}>
        {logoUrl ? (
          <img src={logoUrl} alt="" style={{ width: '11cqw', height: '11cqw', flex: '0 0 11cqw', borderRadius: '3cqw', objectFit: 'contain', background: '#FFFFFF', padding: '1.2cqw', boxSizing: 'border-box' }} />
        ) : (
          <div style={{ width: '11cqw', height: '11cqw', flex: '0 0 11cqw', borderRadius: '3cqw', display: 'grid', placeItems: 'center', background: accent, color: template.light ? '#FFFFFF' : background, fontSize: '4.4cqw', fontWeight: 900 }}>
            {(card.establishmentName || 'K').slice(0, 1).toUpperCase()}
          </div>
        )}
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '4.4cqw', fontWeight: 800, letterSpacing: '-.01em', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{card.establishmentName || 'Votre établissement'}</div>
          <div style={{ ...label(muted), fontSize: '2.1cqw', marginTop: '.6cqw' }}>Carte fidélité</div>
        </div>
      </div>
      <div style={{ textAlign: 'right', flex: '0 0 auto' }}>
        <div style={label(immersive && photo ? '#FFFFFFCC' : accent)}>{card.customerTierName ? 'Niveau' : mode === 'STAMP' ? 'Visites' : 'Solde'}</div>
        <div style={{ marginTop: '.6cqw', fontSize: '4.6cqw', fontWeight: 800 }}>
          {card.customerTierName || (mode === 'STAMP' ? `${stamps}/${goal}` : `${points.toLocaleString('fr-FR')} pts`)}
        </div>
      </div>
    </div>
  );

  const value = (color: string, labelColor: string, shadow = false) => (
    <div style={{ color }}>
      <div style={label(labelColor)}>{mainLabel}</div>
      <div style={{ marginTop: '.5cqw', fontSize: '14cqw', lineHeight: .95, fontWeight: 900, letterSpacing: '-.04em', textShadow: shadow ? '0 2px 14px rgba(0,0,0,.45)' : 'none' }}>{mainValue}</div>
    </div>
  );

  // Stamps always sit on one line (up to 12): they shrink as the goal grows.
  const stampSize = Math.min(9.6, (89 - (goal - 1) * 1.4) / goal);
  const stampsGrid = mode === 'STAMP' ? (
    <div style={{ display: 'flex', justifyContent: goal < 8 ? 'flex-start' : 'space-between', gap: '1.4cqw' }}>
      {Array.from({ length: goal }).map((_, index) => {
        const filled = index < stamps;
        const shape = config.stamp_style === 'squares' ? '1.8cqw' : '50%';
        const mark = config.stamp_style === 'stars' ? '★' : config.stamp_style === 'hearts' ? '♥' : '✓';
        return (
          <div key={index} style={{ width: `${stampSize}cqw`, height: `${stampSize}cqw`, flex: '0 1 auto', boxSizing: 'border-box', borderRadius: shape, display: 'grid', placeItems: 'center', fontSize: `${stampSize * 0.46}cqw`, fontWeight: 900, border: `0.4cqw solid ${filled ? accent : faint}`, background: filled ? accent : 'transparent', color: filled ? (template.light ? '#FFFFFF' : background) : muted }}>
            {filled ? mark : index + 1}
          </div>
        );
      })}
    </div>
  ) : null;

  const fields = (
    <>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.25fr', gap: '3cqw' }}>
        <div style={{ minWidth: 0 }}>
          <div style={label(muted)}>Membre</div>
          <div style={{ marginTop: '.8cqw', fontSize: '3.7cqw', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{card.customerName || 'Client'}</div>
        </div>
        <div style={{ minWidth: 0, textAlign: 'right' }}>
          <div style={label(muted)}>{reached ? 'Récompense prête' : mode === 'DISCOUNT' ? 'Avantage' : 'Prochaine récompense'}</div>
          <div style={{ marginTop: '.8cqw', fontSize: '3.7cqw', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: reached ? accent : text }}>
            {mode === 'DISCOUNT' ? `-${discount}% dès ${threshold.toLocaleString('fr-FR')} pts` : rewardName}
          </div>
        </div>
      </div>
      {target && mode !== 'STAMP' ? (
        <div>
          <div style={{ height: '3cqw', borderRadius: '999px', background: faint, overflow: 'hidden' }}>
            <div style={{ width: `${Math.max(4, progress * 100)}%`, height: '100%', borderRadius: '999px', background: accent }} />
          </div>
          <div style={{ marginTop: '1.4cqw', display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', fontSize: '2.8cqw', color: muted }}>
            <span>{reached ? 'Objectif atteint' : `Encore ${(target - current).toLocaleString('fr-FR')} pts`}</span>
            <span style={{ fontSize: '4.4cqw', fontWeight: 900, color: text }}>{current.toLocaleString('fr-FR')} / {target.toLocaleString('fr-FR')}</span>
          </div>
        </div>
      ) : null}
      {card.raffleTitle && (
        <div style={{ padding: '2cqw 2.8cqw', borderRadius: '2.6cqw', border: `1px solid ${accent}66`, fontSize: '2.8cqw', display: 'flex', justifyContent: 'space-between', gap: '2cqw' }}>
          <span style={{ fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>🎟 {card.raffleTitle}</span>
          {card.rafflePrize && <span style={{ color: muted, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{card.rafflePrize}</span>}
        </div>
      )}
    </>
  );

  const frameStyle: CSSProperties = qrFrame === 'accent'
    ? { background: '#FFFFFF', border: `1.2cqw solid ${accent}` }
    : qrFrame === 'glass'
      ? { background: 'rgba(255,255,255,.92)', border: '0.6cqw solid rgba(255,255,255,.45)', backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)' }
      : { background: '#FFFFFF' };

  const currentMessage = messages.length ? messages[messageIndex % messages.length] : null;
  const onPhoto = immersive && Boolean(photo);
  const messagePanel = currentMessage ? (
    <div
      key={currentMessage.id}
      style={{
        flex: 1,
        minWidth: 0,
        alignSelf: 'stretch',
        minHeight: showQr ? `${qrWidth}cqw` : '18cqw',
        boxSizing: 'border-box',
        padding: '2.4cqw 2.8cqw',
        borderRadius: '3cqw',
        background: onPhoto ? 'rgba(0,0,0,.38)' : `${text}12`,
        border: `1px solid ${accent}55`,
        display: 'flex',
        flexDirection: 'column',
        gap: '1cqw',
        backdropFilter: onPhoto ? 'blur(6px)' : undefined,
        WebkitBackdropFilter: onPhoto ? 'blur(6px)' : undefined,
        animation: 'kyPassMessage .45s ease',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '2cqw' }}>
        <span style={label(onPhoto ? '#FFFFFFCC' : accent)}>Message</span>
        {messages.length > 1 && (
          <span style={{ display: 'flex', gap: '0.8cqw' }}>
            {messages.map((item, index) => (
              <span key={item.id} style={{ width: '1.3cqw', height: '1.3cqw', borderRadius: '50%', background: index === messageIndex % messages.length ? accent : faint }} />
            ))}
          </span>
        )}
      </div>
      <div style={{ display: 'flex', gap: '1.6cqw', alignItems: 'flex-start' }}>
        <span style={{ fontSize: '4.2cqw', lineHeight: 1.1 }}>{currentMessage.icon}</span>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '3.3cqw', fontWeight: 800, lineHeight: 1.25, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{currentMessage.title}</div>
          {currentMessage.text && (
            <div style={{ marginTop: '0.6cqw', fontSize: '2.7cqw', lineHeight: 1.35, color: muted, display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{currentMessage.text}</div>
          )}
        </div>
      </div>
    </div>
  ) : null;

  const qrBlock = (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flex: '0 0 auto' }}>
      {showQr && (
        <div style={{ width: `${qrWidth}cqw`, aspectRatio: '1', padding: '1.6cqw', borderRadius: '3cqw', boxSizing: 'border-box', boxShadow: '0 10px 26px rgba(0,0,0,.25)', ...frameStyle }}>
          {qr ? <img src={qr} alt="QR Code fidélité" style={{ width: '100%', height: '100%', display: 'block' }} /> : null}
        </div>
      )}
      {card.loyaltyNumber && <div style={{ marginTop: '1.2cqw', fontSize: '2.4cqw', letterSpacing: '.18em', color: muted, whiteSpace: 'nowrap' }}>{card.loyaltyNumber}</div>}
    </div>
  );

  const barcode = (
    <div style={{ position: 'relative', marginTop: 'auto', padding: messagePanel ? '2.5cqw 5.5cqw 4.5cqw' : '2.5cqw 0 4.5cqw', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      <style>{'@keyframes kyPassMessage{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}'}</style>
      {messagePanel ? (
        <div style={{ display: 'flex', gap: '3cqw', alignItems: 'flex-start', width: '100%' }}>
          {messagePanel}
          {qrBlock}
        </div>
      ) : qrBlock}
      {onInviteFriend && (
        <button type="button" onClick={onInviteFriend} style={{ marginTop: '1.8cqw', padding: '1.4cqw 4cqw', borderRadius: '999px', border: 'none', background: accent, color: template.light ? '#FFFFFF' : background, fontSize: '2.8cqw', fontWeight: 800, cursor: 'pointer' }}>
          🎁 Inviter un ami
        </button>
      )}
    </div>
  );

  const body = (children: ReactNode) => (
    <div style={{ position: 'relative', padding: '4cqw 5.5cqw 0', display: 'flex', flexDirection: 'column', gap: '3.2cqw' }}>{children}</div>
  );

  if (immersive) {
    return (
      <div style={shell}>
        <div style={{ position: 'absolute', inset: 0, zIndex: -1 }}>
          {art(photo
            ? 'linear-gradient(180deg, rgba(0,0,0,.55) 0%, rgba(0,0,0,.2) 30%, rgba(0,0,0,.45) 55%, rgba(0,0,0,.82) 100%)'
            : `linear-gradient(180deg, transparent 40%, ${background}E6 100%)`)}
        </div>
        {bottomEffect}
        {header}
        <div style={{ position: 'relative', padding: '8cqw 5.5cqw 2cqw' }}>{value(text, photo ? '#FFFFFFCC' : accent, Boolean(photo))}</div>
        {body(<>{stampsGrid}{fields}</>)}
        {barcode}
      </div>
    );
  }

  if (layout === 'top') {
    return (
      <div style={shell}>
        {bottomEffect}
        {header}
        <div style={{ padding: '1cqw 5.5cqw 3cqw' }}>{value(text, accent)}</div>
        <div style={{ position: 'relative', height: '30cqw', flex: '0 0 30cqw', margin: '0 5.5cqw', borderRadius: '4cqw', overflow: 'hidden' }}>
          {art(photo ? 'linear-gradient(180deg, transparent 50%, rgba(0,0,0,.25) 100%)' : 'transparent')}
        </div>
        {body(<>{stampsGrid}{fields}</>)}
        {barcode}
      </div>
    );
  }

  return (
    <div style={shell}>
      {bottomEffect}
      {header}
      <div style={{ position: 'relative', height: '40cqw', flex: '0 0 40cqw', overflow: 'hidden' }}>
        {art(`linear-gradient(180deg, transparent 30%, ${photo ? 'rgba(0,0,0,.62)' : `${background}CC`} 100%)`)}
        <div style={{ position: 'absolute', left: '5.5cqw', right: '5.5cqw', bottom: '4cqw' }}>
          {value(photo ? '#FFFFFF' : text, photo ? '#FFFFFFCC' : accent, Boolean(photo))}
        </div>
      </div>
      {body(<>{stampsGrid}{fields}</>)}
      {barcode}
    </div>
  );
}
