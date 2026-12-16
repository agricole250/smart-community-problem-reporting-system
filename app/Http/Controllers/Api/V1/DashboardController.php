<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Responses\ApiResponse;
use App\Models\Category;
use App\Models\Department;
use App\Models\Report;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

class DashboardController extends Controller
{
    use ApiResponse;

    public function summary(): JsonResponse
    {
        $total = Report::count();
        $resolved = Report::where('status', 'resolved')->count();

        return $this->successResponse([
            'total_reports' => $total,
            'new_today' => Report::whereDate('created_at', today())->count(),
            'resolved_reports' => $resolved,
            'resolution_rate_percent' => $total === 0 ? 0 : round(($resolved / $total) * 100, 2),
            'reports_by_status' => Report::query()
                ->select('status', DB::raw('COUNT(*) as total'))
                ->groupBy('status')
                ->orderBy('status')
                ->get(),
        ], 'Dashboard summary retrieved successfully.');
    }

    public function categories(): JsonResponse
    {
        $summary = Category::query()
            ->withCount('reports')
            ->with('department:id,name')
            ->orderBy('name')
            ->get()
            ->map(fn (Category $category) => [
                'category_id' => $category->id,
                'category' => $category->name,
                'department' => $category->department->name,
                'reports_count' => $category->reports_count,
            ]);

        return $this->successResponse($summary, 'Category statistics retrieved successfully.');
    }

    public function departments(): JsonResponse
    {
        $summary = Department::query()
            ->leftJoin('report_assignments', function ($join) {
                $join->on('departments.id', '=', 'report_assignments.department_id')
                    ->where('report_assignments.assignment_status', '=', 'active');
            })
            ->leftJoin('reports', 'report_assignments.report_id', '=', 'reports.id')
            ->select(
                'departments.id',
                'departments.name',
                DB::raw('COUNT(DISTINCT report_assignments.report_id) as assigned_reports'),
                DB::raw("COUNT(DISTINCT CASE WHEN reports.status = 'resolved' THEN reports.id END) as resolved_reports"),
                DB::raw("COUNT(DISTINCT CASE WHEN reports.status IN ('submitted', 'under_review', 'in_progress', 'reopened') THEN reports.id END) as open_reports")
            )
            ->groupBy('departments.id', 'departments.name')
            ->orderBy('departments.name')
            ->get();

        return $this->successResponse($summary, 'Department statistics retrieved successfully.');
    }

    public function statuses(): JsonResponse
    {
        $summary = Report::query()
            ->select('status', DB::raw('COUNT(*) as total'))
            ->groupBy('status')
            ->orderBy('status')
            ->get();

        return $this->successResponse($summary, 'Status statistics retrieved successfully.');
    }
}
