<?php

namespace App\Enums;

enum ReportStatus: string
{
    case Submitted = 'submitted';
    case UnderReview = 'under_review';
    case InProgress = 'in_progress';
    case Resolved = 'resolved';
    case Rejected = 'rejected';
    case Reopened = 'reopened';

    public function canTransitionTo(self $next): bool
    {
        return in_array($next, match ($this) {
            self::Submitted => [self::UnderReview, self::Rejected],
            self::UnderReview => [self::InProgress, self::Rejected],
            self::InProgress => [self::Resolved, self::Rejected],
            self::Resolved => [self::Reopened],
            self::Rejected => [self::Reopened],
            self::Reopened => [self::UnderReview, self::InProgress, self::Rejected],
        }, true);
    }

    public function label(): string
    {
        return str($this->value)->replace('_', ' ')->title()->toString();
    }
}
