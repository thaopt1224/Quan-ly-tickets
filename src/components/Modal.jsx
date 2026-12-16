/**
 * size: 'default' (560px) | 'lg' (780px) | 'wide' (gần full màn hình, chiều cao cố định)
 * footer: nội dung thanh dưới cùng, luôn hiển thị (không cuộn theo nội dung)
 * bodyClassName: thêm class cho phần thân (vd bỏ padding để tự chia cột)
 */
export default function Modal({
  title,
  children,
  onClose,
  footer,
  size = 'default',
  bodyClassName = '',
}) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className={`modal modal-${size}`}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <div className="modal-head">
          <h2>{title}</h2>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Đóng">
            ×
          </button>
        </div>
        <div className={`modal-body ${bodyClassName}`.trim()}>{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  )
}
