<?php

namespace App\Http\Requests\Api\V1;

use App\Enums\ReportStatus;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateReportStatusRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'status' => [
                'required',
                Rule::in(array_map(
                    fn (ReportStatus $status) => $status->value,
                    array_filter(ReportStatus::cases(), fn (ReportStatus $status) => $status !== ReportStatus::Reopened)
                )),
            ],
            'remarks' => [
                Rule::requiredIf(in_array($this->input('status'), ['resolved', 'rejected'], true)),
                'nullable',
                'string',
                'max:2000',
            ],
        ];
    }
}
