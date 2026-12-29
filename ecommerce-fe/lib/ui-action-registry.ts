import type { ApiClientError } from '@/lib/http';

export type UiActionType =
  | 'ADJUST_CART_QUANTITIES'
  | 'REMOVE_INVALID_ITEMS'
  | 'CONFIRM_NEW_PRICES'
  | 'KEEP_LOADING_AND_RETRY'
  | 'REGENERATE_IDEMPOTENCY_KEY'
  | 'SHOW_TIMEOUT_REORDER'
  | 'SHOW_CONFLICT_REFUND_NOTICE'
  | 'CLEAR_VOUCHER_INPUT'
  | 'SHOW_VOUCHER_CONDITION'
  | 'REMOVE_VOUCHER_AND_REFRESH'
  | 'SELECT_SINGLE_VOUCHER_PER_SCOPE'
  | 'SWITCH_PAYMENT_METHOD'
  | 'DISABLE_COD_OPTION'
  | 'REFRESH_ORDER_DETAIL'
  | 'SHOW_CANCEL_APPROVAL_MODAL'
  | 'RETRY_OR_SELECT_OTHER_CARRIER'
  | 'REDIRECT_LOGIN'
  | 'WAIT_AND_RETRY'
  | 'FIX_INPUT_FIELDS'
  | 'NONE';

export interface UiActionHandlers {
  onAdjustCartQuantities?: (err: ApiClientError) => void;
  onRemoveInvalidItems?: (err: ApiClientError) => void;
  onConfirmNewPrices?: (err: ApiClientError) => void;
  onKeepLoadingAndRetry?: (err: ApiClientError) => void;
  onRegenerateIdempotencyKey?: (err: ApiClientError) => void;
  onShowTimeoutReorder?: (err: ApiClientError) => void;
  onShowConflictRefundNotice?: (err: ApiClientError) => void;
  onClearVoucherInput?: (err: ApiClientError) => void;
  onShowVoucherCondition?: (err: ApiClientError) => void;
  onRemoveVoucherAndRefresh?: (err: ApiClientError) => void;
  onSelectSingleVoucherPerScope?: (err: ApiClientError) => void;
  onSwitchPaymentMethod?: (err: ApiClientError) => void;
  onDisableCodOption?: (err: ApiClientError) => void;
  onRefreshOrderDetail?: (err: ApiClientError) => void;
  onShowCancelApprovalModal?: (err: ApiClientError) => void;
  onRetryOrSelectOtherCarrier?: (err: ApiClientError) => void;
  onRedirectLogin?: (err: ApiClientError) => void;
  onWaitAndRetry?: (err: ApiClientError) => void;
  onFixInputFields?: (err: ApiClientError) => void;
  onFallback?: (err: ApiClientError) => void;
}

const CODE_TO_ACTION: Record<string, UiActionType> = {
  ERR_INV_OUT_OF_STOCK: 'ADJUST_CART_QUANTITIES',
  ERR_SKU_UNAVAILABLE: 'REMOVE_INVALID_ITEMS',
  ERR_ORD_PRICE_CHANGED: 'CONFIRM_NEW_PRICES',
  ERR_IDEMPOTENCY_IN_PROGRESS: 'KEEP_LOADING_AND_RETRY',
  ERR_IDEMPOTENCY_KEY_REUSED: 'REGENERATE_IDEMPOTENCY_KEY',
  ERR_ORD_PAYMENT_TIMEOUT: 'SHOW_TIMEOUT_REORDER',
  ERR_PAY_CONFLICT_LATE_WEBHOOK: 'SHOW_CONFLICT_REFUND_NOTICE',
  ERR_VOUCHER_INVALID_OR_EXPIRED: 'CLEAR_VOUCHER_INPUT',
  ERR_VOUCHER_MIN_ORDER_NOT_MET: 'SHOW_VOUCHER_CONDITION',
  ERR_VOUCHER_QUOTA_EXCEEDED: 'REMOVE_VOUCHER_AND_REFRESH',
  ERR_VOUCHER_STACKING_VIOLATION: 'SELECT_SINGLE_VOUCHER_PER_SCOPE',
  ERR_COD_LIMIT_EXCEEDED: 'SWITCH_PAYMENT_METHOD',
  ERR_COD_ACCOUNT_BLOCKED: 'DISABLE_COD_OPTION',
  ERR_ORD_INVALID_STATE_TRANSITION: 'REFRESH_ORDER_DETAIL',
  ERR_ORD_CANCEL_NOT_ALLOWED: 'SHOW_CANCEL_APPROVAL_MODAL',
  ERR_3PL_SERVICE_UNAVAILABLE: 'RETRY_OR_SELECT_OTHER_CARRIER',
  ERR_UNAUTHORIZED: 'REDIRECT_LOGIN',
  ERR_TOKEN_EXPIRED: 'REDIRECT_LOGIN',
  ERR_RATE_LIMITED: 'WAIT_AND_RETRY',
  ERR_VALIDATION: 'FIX_INPUT_FIELDS',
};

export function resolveUiAction(err: ApiClientError): UiActionType {
  if (err.uiAction && err.uiAction !== 'NONE') {
    return err.uiAction as UiActionType;
  }
  if (err.code && CODE_TO_ACTION[err.code]) {
    return CODE_TO_ACTION[err.code];
  }
  if (err.status === 401) {
    return 'REDIRECT_LOGIN';
  }
  return 'NONE';
}

export function dispatchUiAction(err: ApiClientError, handlers: UiActionHandlers): boolean {
  const action = resolveUiAction(err);

  switch (action) {
    case 'ADJUST_CART_QUANTITIES':
      if (handlers.onAdjustCartQuantities) {
        handlers.onAdjustCartQuantities(err);
        return true;
      }
      break;
    case 'REMOVE_INVALID_ITEMS':
      if (handlers.onRemoveInvalidItems) {
        handlers.onRemoveInvalidItems(err);
        return true;
      }
      break;
    case 'CONFIRM_NEW_PRICES':
      if (handlers.onConfirmNewPrices) {
        handlers.onConfirmNewPrices(err);
        return true;
      }
      break;
    case 'KEEP_LOADING_AND_RETRY':
      if (handlers.onKeepLoadingAndRetry) {
        handlers.onKeepLoadingAndRetry(err);
        return true;
      }
      break;
    case 'REGENERATE_IDEMPOTENCY_KEY':
      if (handlers.onRegenerateIdempotencyKey) {
        handlers.onRegenerateIdempotencyKey(err);
        return true;
      }
      break;
    case 'SHOW_TIMEOUT_REORDER':
      if (handlers.onShowTimeoutReorder) {
        handlers.onShowTimeoutReorder(err);
        return true;
      }
      break;
    case 'SHOW_CONFLICT_REFUND_NOTICE':
      if (handlers.onShowConflictRefundNotice) {
        handlers.onShowConflictRefundNotice(err);
        return true;
      }
      break;
    case 'CLEAR_VOUCHER_INPUT':
      if (handlers.onClearVoucherInput) {
        handlers.onClearVoucherInput(err);
        return true;
      }
      break;
    case 'SHOW_VOUCHER_CONDITION':
      if (handlers.onShowVoucherCondition) {
        handlers.onShowVoucherCondition(err);
        return true;
      }
      break;
    case 'REMOVE_VOUCHER_AND_REFRESH':
      if (handlers.onRemoveVoucherAndRefresh) {
        handlers.onRemoveVoucherAndRefresh(err);
        return true;
      }
      break;
    case 'SELECT_SINGLE_VOUCHER_PER_SCOPE':
      if (handlers.onSelectSingleVoucherPerScope) {
        handlers.onSelectSingleVoucherPerScope(err);
        return true;
      }
      break;
    case 'SWITCH_PAYMENT_METHOD':
      if (handlers.onSwitchPaymentMethod) {
        handlers.onSwitchPaymentMethod(err);
        return true;
      }
      break;
    case 'DISABLE_COD_OPTION':
      if (handlers.onDisableCodOption) {
        handlers.onDisableCodOption(err);
        return true;
      }
      break;
    case 'REFRESH_ORDER_DETAIL':
      if (handlers.onRefreshOrderDetail) {
        handlers.onRefreshOrderDetail(err);
        return true;
      }
      break;
    case 'SHOW_CANCEL_APPROVAL_MODAL':
      if (handlers.onShowCancelApprovalModal) {
        handlers.onShowCancelApprovalModal(err);
        return true;
      }
      break;
    case 'RETRY_OR_SELECT_OTHER_CARRIER':
      if (handlers.onRetryOrSelectOtherCarrier) {
        handlers.onRetryOrSelectOtherCarrier(err);
        return true;
      }
      break;
    case 'REDIRECT_LOGIN':
      if (handlers.onRedirectLogin) {
        handlers.onRedirectLogin(err);
        return true;
      }
      break;
    case 'WAIT_AND_RETRY':
      if (handlers.onWaitAndRetry) {
        handlers.onWaitAndRetry(err);
        return true;
      }
      break;
    case 'FIX_INPUT_FIELDS':
      if (handlers.onFixInputFields) {
        handlers.onFixInputFields(err);
        return true;
      }
      break;
    default:
      break;
  }

  handlers.onFallback?.(err);
  return false;
}
