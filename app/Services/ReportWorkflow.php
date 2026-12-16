<?php

namespace App\Services;

use App\Enums\ReportStatus;
use App\Models\Department;
use App\Models\Report;
use App\Models\ReportAssignment;
use App\Models\StatusHistory;
use App\Models\User;
use App\Models\UserNotification;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class ReportWorkflow
{
    public function assign(
        Report $report,
        User $actor,
        Department $department,
        ?User $assignee = null
    ): ReportAssignment {
        return DB::transaction(function () use ($report, $actor, $department, $assignee) {
            $report->assignments()
                ->where('assignment_status', 'active')
                ->update(['assignment_status' => 'transferred']);

            $assignment = $report->assignments()->create([
                'department_id' => $department->id,
                'assigned_to' => $assignee?->id,
                'assigned_by' => $actor->id,
                'assigned_at' => now(),
                'assignment_status' => 'active',
            ]);

            $message = "Report {$report->report_code} has been assigned to {$department->name}.";

            $this->notifyDepartment($department->id, $report, 'report_assigned', $message);
            $this->notifyCitizen($report, 'report_assigned', $message);

            return $assignment->load(['department', 'assignee', 'assigner']);
        });
    }

    public function transition(
        Report $report,
        User $actor,
        ReportStatus $nextStatus,
        ?string $remarks = null
    ): Report {
        return DB::transaction(function () use ($report, $actor, $nextStatus, $remarks) {
            $lockedReport = Report::query()->lockForUpdate()->findOrFail($report->id);
            $currentStatus = ReportStatus::from($lockedReport->status);

            if (! $currentStatus->canTransitionTo($nextStatus)) {
                throw ValidationException::withMessages([
                    'status' => ["A report cannot move from {$currentStatus->label()} to {$nextStatus->label()}."],
                ]);
            }

            $lockedReport->update(['status' => $nextStatus->value]);

            StatusHistory::create([
                'report_id' => $lockedReport->id,
                'previous_status' => $currentStatus->value,
                'new_status' => $nextStatus->value,
                'changed_by' => $actor->id,
                'remarks' => $remarks,
                'changed_at' => now(),
            ]);

            $message = "Report {$lockedReport->report_code} is now {$nextStatus->label()}.";
            $this->notifyCitizen($lockedReport, 'report_status', $message);

            $departmentId = $lockedReport->assignments()
                ->where('assignment_status', 'active')
                ->value('department_id');

            if ($departmentId !== null) {
                $this->notifyDepartment($departmentId, $lockedReport, 'report_status', $message);
            }

            return $lockedReport->fresh([
                'citizen',
                'category.department',
                'activeAssignment.department',
                'activeAssignment.assignee',
                'images',
                'statusHistories.changedBy',
            ]);
        });
    }

    private function notifyDepartment(
        int $departmentId,
        Report $report,
        string $type,
        string $message
    ): void {
        $recipientIds = User::query()
            ->where('department_id', $departmentId)
            ->where('is_active', true)
            ->whereHas('role', fn ($query) => $query->whereIn('slug', [
                'department_manager',
                'department_staff',
            ]))
            ->pluck('id');

        foreach ($recipientIds as $userId) {
            UserNotification::create([
                'user_id' => $userId,
                'report_id' => $report->id,
                'type' => $type,
                'message' => $message,
            ]);
        }
    }

    private function notifyCitizen(Report $report, string $type, string $message): void
    {
        UserNotification::create([
            'user_id' => $report->citizen_id,
            'report_id' => $report->id,
            'type' => $type,
            'message' => $message,
        ]);
    }
}
