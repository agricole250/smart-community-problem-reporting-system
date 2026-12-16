<?php

namespace App\Policies;

use App\Models\Report;
use App\Models\User;

class ReportPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->hasRole('administrator', 'citizen', 'department_manager', 'department_staff');
    }

    public function view(User $user, Report $report): bool
    {
        if ($user->hasRole('administrator')) {
            return true;
        }

        if ($user->hasRole('citizen')) {
            return $report->citizen_id === $user->id;
        }

        return $this->isAssignedDepartmentUser($user, $report);
    }

    public function create(User $user): bool
    {
        return $user->hasRole('citizen');
    }

    public function update(User $user, Report $report): bool
    {
        return $user->hasRole('administrator')
            || ($user->hasRole('citizen')
                && $report->citizen_id === $user->id
                && $report->status === 'submitted');
    }

    public function delete(User $user, Report $report): bool
    {
        return $user->hasRole('administrator')
            || ($user->hasRole('citizen')
                && $report->citizen_id === $user->id
                && $report->status === 'submitted');
    }

    public function changeStatus(User $user, Report $report): bool
    {
        return $user->hasRole('administrator')
            || ($user->hasRole('department_manager', 'department_staff')
                && $this->isAssignedDepartmentUser($user, $report));
    }

    public function uploadImage(User $user, Report $report): bool
    {
        return $user->hasRole('administrator')
            || ($user->hasRole('citizen')
                && $report->citizen_id === $user->id
                && $report->status === 'submitted')
            || ($user->hasRole('department_manager', 'department_staff')
                && $this->isAssignedDepartmentUser($user, $report));
    }

    public function deleteImage(User $user, Report $report): bool
    {
        return $user->hasRole('administrator')
            || ($user->hasRole('citizen')
                && $report->citizen_id === $user->id
                && $report->status === 'submitted')
            || ($user->hasRole('department_manager', 'department_staff')
                && $this->isAssignedDepartmentUser($user, $report));
    }

    public function assign(User $user, Report $report): bool
    {
        return $user->hasRole('administrator')
            || ($user->hasRole('department_manager')
                && $this->isAssignedDepartmentUser($user, $report));
    }

    public function reopen(User $user, Report $report): bool
    {
        return $user->hasRole('administrator')
            || ($user->hasRole('citizen') && $report->citizen_id === $user->id)
            || ($user->hasRole('department_manager', 'department_staff')
                && $this->isAssignedDepartmentUser($user, $report));
    }

    private function isAssignedDepartmentUser(User $user, Report $report): bool
    {
        return $user->department_id !== null
            && $user->department?->is_active === true
            && $report->assignments()
                ->where('department_id', $user->department_id)
                ->where('assignment_status', 'active')
                ->exists();
    }
}
