<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <title>
        @if ($status === 'suspended')
            Your organization has been suspended
        @else
            Your organization is active again
        @endif
    </title>
</head>
<body style="font-family: Arial, sans-serif; background-color: #f4f6fb; padding: 32px;">
    <table role="presentation" width="100%" style="max-width: 480px; margin: 0 auto; background: #ffffff; border-radius: 8px; overflow: hidden;">
        <tr>
            <td style="background-color: #1E2761; padding: 24px; text-align: center;">
                <span style="color: #ffffff; font-size: 22px; font-weight: bold;">EVENTIFY</span>
            </td>
        </tr>
        <tr>
            <td style="padding: 32px;">
                @if ($status === 'suspended')
                <h2 style="color: #1A1A2E; margin-top: 0;">Your organization has been suspended</h2>
                @else
                <h2 style="color: #1A1A2E; margin-top: 0;">Your organization is active again</h2>
                @endif
                <p style="color: #434B63; line-height: 1.6;">
                    Hello {{ $organizationName }},
                </p>
                @if ($status === 'suspended')
                <p style="color: #434B63; line-height: 1.6;">
                    An admin has suspended your Eventify organization account. You cannot
                    sign in or publish events until it is reactivated. Here is the reason
                    from our team:
                </p>
                @else
                <p style="color: #434B63; line-height: 1.6;">
                    Good news! An admin has reactivated your Eventify organization account.
                    You can sign in again and publish events as before.
                </p>
                @endif
                @if ($status === 'suspended' && $reason)
                <div style="background-color: #f4f6fb; border-left: 4px solid #1E2761; padding: 16px; margin: 24px 0; color: #1A1A2E; line-height: 1.6;">
                    {!! nl2br(e($reason)) !!}
                </div>
                @endif
                <p style="color: #6B7280; font-size: 13px; line-height: 1.6;">
                    If you have questions about this decision, please contact our support team.
                </p>
            </td>
        </tr>
    </table>
</body>
</html>